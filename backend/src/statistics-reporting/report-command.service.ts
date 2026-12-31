import type { Request } from 'express';
import type { Prisma } from '../generated/prisma/client';
import {
  BusinessHistoryService,
  type BusinessHistoryPageRequest,
} from '../audit/business-history.service';
import { AuditWriterService } from '../audit/audit-writer.service';
import { AuthService } from '../identity-access/auth.service';
import {
  reportPolicy,
  requireReportAction,
  requireReportContributor,
  type ReportWrite,
} from '../identity-access/authority.policy';
import {
  assertRevision,
  businessText,
  conflict,
  denied,
  invalid,
  missing,
  uuid,
} from '../identity-access/accounts.dto';
import { readCookie, SESSION_COOKIE } from '../identity-access/csrf.service';
import { contentDigest } from '../platform/content-digest';
import { CommandReceiptService, type ReceiptOutcome } from '../platform/command-receipt.service';
import { DatabaseService } from '../platform/database.service';
import type {
  LockResource,
  MissingLockResource,
  TransactionContext,
} from '../platform/transaction-context';

// Use well-formed IDs for lock discovery. Report malformed IDs after authorization.
export function lockHint(value: unknown) {
  if (typeof value !== 'string') return undefined;
  try {
    return uuid(value);
  } catch {
    return undefined;
  }
}
type Subject = { seasonId: string; caseId?: string; versionId?: string };
type Snapshot = { revision: bigint; state: string; sourceId: string };
export type ReportFacts = Subject & Snapshot & { preparedBy: string; editors: readonly string[] };
type Command = Subject & {
  action: ReportWrite;
  expectedRevision?: string;
  sourceKey?: string;
  reason?: string;
  content?: unknown;
};
type Review = { current: unknown; content: unknown; stored?: unknown };
type Owner = {
  resolveCase?: boolean;
  normalize?: () => Pick<Command, 'expectedRevision' | 'sourceKey' | 'content' | 'reason'>;
  projectCreation?: (context: TransactionContext, outcome: ReceiptOutcome) => Promise<void>;
  discover?: (db: Prisma.TransactionClient) => Promise<LockResource[]>;
  load: (context: TransactionContext) => Promise<ReportFacts>;
  review: (context: TransactionContext) => Promise<Review>;
  apply: (
    context: TransactionContext,
    actor: string,
    now: Date,
  ) => Promise<Snapshot & { caseId: string; versionId: string }>;
};

export function reportSourceKey(
  actor: string,
  action: ReportWrite,
  facts: ReportFacts,
  review: Review,
) {
  return contentDigest({ actor, action, facts, current: review.current, content: review.content });
}
// Missing row locks abort acquisition before DatabaseService's normal authority check.
// Recheck only access, never load proposal content or execute a partially locked command.
export async function missingReportResource(
  _db: Prisma.TransactionClient,
  _resource: MissingLockResource,
  context: TransactionContext,
): Promise<never> {
  await context.recheckAuthority();
  throw missing();
}
function summary(snapshot: Snapshot, versionId?: string) {
  return {
    state: snapshot.state,
    revision: String(snapshot.revision),
    ...(versionId && { versionId: uuid(versionId) }),
    sourceId: uuid(snapshot.sourceId),
  };
}

/** The owner loads scoped identities under locks and supplies reviewed facts only for advancement.
 * Keep sourceId as an immutable snapshot reference, never a raw report or a client token. */
export class ReportCommandService {
  private readonly receipts = new CommandReceiptService();
  private readonly audit = new AuditWriterService();
  constructor(
    private readonly database: DatabaseService,
    private readonly auth: AuthService,
    private readonly origin: string,
  ) {}

  async history(
    request: Request,
    seasonId: string,
    kind: 'SeasonSummaryCase' | 'RankingResolutionCase',
    id: string,
    page?: BusinessHistoryPageRequest,
  ) {
    const { sessions } = this.auth;
    const candidate = await sessions.candidate(readCookie(request, SESSION_COOKIE));
    if (!candidate) return sessions.missing();
    seasonId = uuid(seasonId);
    id = uuid(id);
    const locks: LockResource[] = [
      { kind: 'season', key: seasonId, mode: 'shared' },
      {
        kind: kind === 'SeasonSummaryCase' ? 'seasonSummaryCase' : 'rankingResolutionCase',
        key: id,
        mode: 'shared',
      },
    ];
    return this.database.write(
      [...sessions.locks(candidate), ...locks],
      async (context, now) => {
        const live = await sessions.require(context, candidate, now);
        if (live.account.mustChangePassword) throw denied();
        await requireReportAction(context.db, live.account.id, seasonId, 'REPORT_READ');
      },
      async (context) => {
        const live = await sessions.require(context, candidate, await context.now());
        await sessions.touch(context, live);
        return new BusinessHistoryService(this.database, this.auth).listWithin(
          context,
          live.account.id,
          {
            kind,
            id,
            seasonId,
            locks,
            authorize: async (context) => {
              const scoped =
                kind === 'SeasonSummaryCase'
                  ? await context.db.seasonSummaryCase.count({ where: { id, seasonId } })
                  : (
                      await context.db.$queryRaw<
                        { id: string }[]
                      >`SELECT id FROM ranking_resolution_case WHERE id=${id}::uuid AND season_id=${seasonId}::uuid`
                    ).length;
              if (!scoped) throw missing();
            },
          },
          page,
        );
      },
      undefined,
      undefined,
      missingReportResource,
    );
  }

  async execute(request: Request, input: Command, owner: Owner) {
    const { sessions, csrf } = this.auth;
    csrf.requireOrigin(request, this.origin);
    const candidate = await sessions.candidate(readCookie(request, SESSION_COOKIE));
    if (!candidate) return sessions.missing();
    const actor = candidate.accountId;
    const { action } = input;
    const seasonId = lockHint(input.seasonId),
      caseId = lockHint(input.caseId),
      versionId = lockHint(input.versionId);
    const { states, basis } = reportPolicy[action];
    const creating = states.length === 0;
    const release = !basis;
    const ranking = action.startsWith('RANKING_');
    const locks: LockResource[] = [...sessions.locks(candidate)];
    if (seasonId) locks.push({ kind: 'season', key: seasonId, mode: 'exclusive' });
    if (caseId)
      locks.push({
        kind: ranking ? 'rankingResolutionCase' : 'seasonSummaryCase',
        key: caseId,
        mode: 'exclusive',
      });
    if (versionId)
      locks.push({
        kind: ranking ? 'rankingResolutionVersion' : 'seasonSummaryVersion',
        key: versionId,
        mode: 'exclusive',
      });
    const principal = { kind: 'ACCOUNT' as const, accountId: actor };
    const authorize = async (context: TransactionContext, now: Date) => {
      const live = await sessions.require(context, candidate, now);
      if (live.account.mustChangePassword) throw denied();
      csrf.requireToken(request.get('X-CSRF-Token'), live.session.csrfToken);
      if (!seasonId) throw invalid();
      const state = await requireReportAction(context.db, actor, seasonId, action);
      if (state !== 'OPEN') throw conflict();
    };
    return this.database.write(
      locks,
      authorize,
      async (context) => {
        if (
          !seasonId ||
          (input.caseId !== undefined && !caseId) ||
          (input.versionId !== undefined && !versionId)
        )
          throw invalid();
        const {
          expectedRevision,
          sourceKey,
          reason: rawReason,
          content,
        } = owner.normalize?.() ?? input;
        if (creating ? !!versionId : (!owner.resolveCase && !caseId) || !versionId) throw invalid();
        if (
          !owner.resolveCase &&
          (caseId
            ? typeof expectedRevision !== 'string' || !/^[1-9]\d*$/.test(expectedRevision)
            : expectedRevision !== undefined)
        )
          throw invalid();
        if (!release && (typeof sourceKey !== 'string' || !/^[a-f0-9]{64}$/.test(sourceKey)))
          throw invalid();
        if (rawReason !== undefined && typeof rawReason !== 'string') throw invalid();
        const reason = rawReason === undefined ? undefined : businessText(rawReason, 'reason');
        if (release && reason === undefined) throw invalid();
        const load = async () => {
          const facts = await owner.load(context);
          if (
            facts.seasonId !== seasonId ||
            (!owner.resolveCase && facts.caseId !== caseId) ||
            facts.versionId !== versionId
          )
            throw missing();
          if (owner.resolveCase) {
            if (!creating && !facts.caseId) throw missing();
            if (
              facts.caseId
                ? typeof expectedRevision !== 'string' || !/^[1-9]\d*$/.test(expectedRevision)
                : expectedRevision !== undefined
            ) {
              if (creating && facts.caseId && expectedRevision === undefined) {
                throw conflict('STATE_CONFLICT');
              }
              throw invalid();
            }
          }
          if (!creating) requireReportContributor(action, actor, facts);
          return facts;
        };
        // Retry still requires current scope and contribution checks. A successful
        // creation may have introduced the parent, so resolve its receipt first.
        const existing = creating ? undefined : await load();
        const work = async (): Promise<ReceiptOutcome> => {
          const facts = existing ?? (await load());
          const effectiveCaseId = caseId ?? facts.caseId;
          if (expectedRevision) assertRevision(facts.revision, expectedRevision);
          if (!creating && !states.some((state) => state === facts.state)) throw conflict();
          if (!release) {
            const review = await owner.review(context);
            if (
              review.current == null ||
              (!creating && contentDigest(review.stored) !== contentDigest(review.current)) ||
              reportSourceKey(actor, action, facts, review) !== sourceKey
            )
              throw conflict('BASIS_CHANGED');
          }
          const now = await context.recheckAuthority();
          const result = await owner.apply(context, actor, now);
          if (
            (effectiveCaseId && result.caseId !== effectiveCaseId) ||
            (versionId && result.versionId !== versionId)
          )
            throw missing();
          await this.audit.append(context, {
            actor: principal,
            action,
            objectKind: ranking ? 'RankingResolutionCase' : 'SeasonSummaryCase',
            objectId: result.caseId,
            seasonId,
            outcome: 'SUCCESS',
            reason,
            before: summary(facts, versionId),
            after: summary(result, result.versionId),
          });
          return {
            status: creating ? 201 : 200,
            data: {
              id: result.versionId,
              relatedId: result.caseId,
              revision: String(result.revision),
            },
          };
        };
        const project = async (_: TransactionContext, outcome: ReceiptOutcome) => {
          if (creating) await owner.projectCreation?.(context, outcome);
          await sessions.touch(
            context,
            await sessions.require(context, candidate, await context.now()),
          );
          return outcome;
        };
        if (action === 'RANKING_EDITED') return project(context, await work());
        const key = request.get('Idempotency-Key');
        if (!key) throw invalid();
        const receiptCaseId = caseId ?? existing?.caseId;
        return this.receipts.execute(
          context,
          {
            accountId: actor,
            action,
            key: uuid(key),
            targetId: versionId ?? seasonId,
            payload: {
              seasonId,
              ...(receiptCaseId && { caseId: receiptCaseId }),
              ...(expectedRevision && { expectedRevision }),
              contentDigest: contentDigest({ content, reason }),
              ...(release ? { reason: reason! } : { reviewedBasisDigest: sourceKey! }),
            },
          },
          work,
          project,
        );
      },
      seasonId ? owner.discover : undefined,
      principal,
      missingReportResource,
    );
  }
}
