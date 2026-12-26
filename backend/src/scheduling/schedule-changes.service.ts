import type { Request } from 'express';
import { createHash, randomUUID } from 'node:crypto';
import type { Prisma, Season } from '../generated/prisma/client';
import {
  assertRevision,
  businessText,
  conflict,
  denied,
  invalid,
  listQuery,
  uuid,
  missing,
} from '../identity-access/accounts.dto';
import { hasSeasonRole } from '../identity-access/authority.policy';
import type {
  HttpBusinessExecutionAdapter,
  HttpBusinessOperation,
} from '../platform/http-business-execution';
import {
  MissingLockResource,
  type LockResource,
  type TransactionContext,
} from '../platform/transaction-context';
import {
  unresolvedRegulationBasis,
  type RegulationActivationService,
} from '../season-regulations/regulation-activation.service';
import {
  discoverSeasonWithDueRules,
  resolveEffectiveRegulationWithInstant,
} from '../season-regulations/season-write-context';
import type {
  ApproveScheduleChangeDto,
  ChangeVersionDto,
  CreateScheduleChangeDto,
  PatchScheduleChangeDto,
  SuccessorScheduleChangeDto,
} from './schedule-changes.dto';
import type { ScheduleDecisionDto, ScheduleReturnDto } from './schedules.dto';
import type { BusinessHistoryService } from '../audit/business-history.service';
import type { AuditAction } from '../audit/audit-payload.policy';
import { withPaginationMeta } from '../platform/response-envelope.interceptor';
import { ApplicationError } from '../platform/application-error';
import type { SeasonDependenciesPort } from '../season-regulations/season-dependencies.port';
import {
  parseScheduleInstant,
  validateSchedule,
  type ApprovedAllocation,
  type PlanningMinutes,
} from './schedule-validation';
import { CommandReceiptService } from '../platform/command-receipt.service';
import { approvedFixtureLabel } from './schedule-descriptors';
import { readOfficialSnapshotDescriptors } from './schedule-projection';
import type { AuditWriterService } from '../audit/audit-writer.service';

const relations = {
  changeCase: true,
  editors: true,
  items: {
    orderBy: { matchId: 'asc' as const },
    include: {
      match: { include: { round: true, currentScheduleRevision: true } },
      expectedScheduleRevision: true,
      proposedStadium: true,
      resultingRevisions: { select: { officialSnapshot: true }, take: 1 },
      decisionEvidence: true,
    },
  },
} satisfies Prisma.ScheduleChangeVersionInclude;
type Version = Prisma.ScheduleChangeVersionGetPayload<{ include: typeof relations }>;
function digest(value: unknown) {
  const canonical = (input: unknown): string => {
    if (Array.isArray(input)) return `[${input.map(canonical).join(',')}]`;
    if (input && typeof input === 'object')
      return `{${Object.entries(input)
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([key, child]) => `${JSON.stringify(key)}:${canonical(child)}`)
        .join(',')}}`;
    return JSON.stringify(input);
  };
  return createHash('sha256').update(canonical(value)).digest('hex');
}
function planning(rule: {
  plannedMinutes: number | null;
  preparationMinutes: number | null;
  releaseMinutes: number | null;
}): PlanningMinutes {
  if (
    rule.plannedMinutes === null ||
    rule.preparationMinutes === null ||
    rule.releaseMinutes === null
  )
    throw conflict('BASIS_CHANGED');
  return {
    plannedMinutes: rule.plannedMinutes,
    preparationMinutes: rule.preparationMinutes,
    releaseMinutes: rule.releaseMinutes,
  };
}
export function savedContentDigest(input: {
  action: string;
  reason: string;
  supportingBasis: string | null;
  items: readonly {
    matchId: string;
    expectedScheduleRevisionId: string;
    expectedMatchRevision: string | bigint;
    proposedAt: Date | string | null;
    proposedStadiumId: string | null;
  }[];
}) {
  return digest({
    action: input.action,
    reason: input.reason,
    supportingBasis: input.supportingBasis ?? null,
    items: [...input.items]
      .map((i) => ({
        matchId: i.matchId.toLowerCase(),
        expectedScheduleRevisionId: i.expectedScheduleRevisionId.toLowerCase(),
        expectedMatchRevision: i.expectedMatchRevision.toString(),
        proposedAt:
          i.proposedAt instanceof Date ? i.proposedAt.toISOString() : (i.proposedAt ?? null),
        proposedStadiumId: i.proposedStadiumId?.toLowerCase() ?? null,
      }))
      .sort((a, b) => a.matchId.localeCompare(b.matchId))
      .map((i) => [
        i.matchId,
        i.expectedScheduleRevisionId,
        i.expectedMatchRevision,
        i.proposedAt,
        i.proposedStadiumId,
      ]),
  });
}

function content(v: Version) {
  return digest({
    id: v.id,
    action: v.action,
    reason: v.reason,
    supportingBasis: v.supportingBasis,
    items: v.items.map((i) => [
      i.matchId,
      i.expectedScheduleRevisionId,
      i.expectedMatchRevision.toString(),
      i.proposedAt?.toISOString() ?? null,
      i.proposedStadiumId,
    ]),
  });
}

/** UC14 owns exact submitted sets and publishes only complete independently approved decisions. */
export class ScheduleChangesService {
  private readonly receipts = new CommandReceiptService();
  constructor(
    private readonly execution: HttpBusinessExecutionAdapter,
    private readonly activation: RegulationActivationService,
    private readonly audit: AuditWriterService,
    private readonly businessHistory: BusinessHistoryService,
    private readonly dependencies: SeasonDependenciesPort,
  ) {}

  private operation(
    seasonId: string | undefined,
    requestId: string | undefined,
    write: boolean,
    input?: CreateScheduleChangeDto,
  ): HttpBusinessOperation {
    const mode = write ? ('exclusive' as const) : ('shared' as const);
    const locate = async (db: Prisma.TransactionClient) =>
      requestId
        ? db.scheduleChangeCase.findUnique({
            where: { id: requestId },
            include: { versions: { include: relations } },
          })
        : null;
    return {
      locks: seasonId
        ? [{ kind: 'season', key: seasonId, mode }]
        : [{ kind: 'scheduleChangeCase', key: requestId!, mode }],
      discover: async (db) => {
        const found = await locate(db),
          sid = seasonId ?? found?.seasonId;
        if (!sid) return [];
        const locks: LockResource[] = write
          ? await discoverSeasonWithDueRules(db, sid, this.activation)
          : [{ kind: 'season', key: sid, mode }];
        if (found)
          locks.push(
            { kind: 'scheduleChangeCase', key: found.id, mode },
            ...found.versions.map((v) => ({
              kind: 'scheduleChangeVersion' as const,
              key: v.id,
              mode,
            })),
          );
        const items = [...(input?.items ?? []), ...(found?.versions.flatMap((v) => v.items) ?? [])];
        const matches = await db.match.findMany({
          where: { id: { in: items.map((i) => i.matchId) } },
          include: { currentScheduleRevision: true },
        });
        for (const m of matches) {
          locks.push(
            { kind: 'match', key: m.id, mode },
            { kind: 'club', key: m.homeClubId, mode },
            { kind: 'club', key: m.awayClubId, mode },
          );
          if (m.currentScheduleRevision?.stadiumId)
            locks.push({ kind: 'stadium', key: m.currentScheduleRevision.stadiumId, mode });
        }
        for (const i of items)
          if (i.proposedStadiumId) locks.push({ kind: 'stadium', key: i.proposedStadiumId, mode });
        for (const item of found?.versions.flatMap((v) => v.items) ?? [])
          if (item.expectedScheduleRevision.stadiumId)
            locks.push({ kind: 'stadium', key: item.expectedScheduleRevision.stadiumId, mode });
        const source = await this.dependencies.discover('targetMatchResults', db, {
          seasonId: sid,
          matchIds: [...new Set(items.map((item) => item.matchId.toLowerCase()))].sort(),
        });
        if (source.status === 'KNOWN') locks.push(...source.locks);
        return locks;
      },
      authorize: async (context, actor) => {
        const sid = seasonId ?? (await locate(context.db))?.seasonId;
        if (!sid) throw missing();
        if (
          !(await hasSeasonRole(
            context.db,
            actor,
            write ? ['SCHEDULING_OFFICER'] : ['SCHEDULING_OFFICER', 'SEASON_MANAGER'],
            sid,
          ))
        )
          throw write ? denied() : missing();
      },
    };
  }
  private async executeSave(
    request: Request,
    operation: HttpBusinessOperation,
    status: 200 | 201,
    intent: () => {
      action: 'SCHEDULE_CHANGE_CREATED' | 'SCHEDULE_CHANGE_EDITED' | 'SCHEDULE_CHANGE_COPIED';
      targetId: string;
      payload: Record<string, string>;
    },
    work: (
      context: TransactionContext,
      actor: string,
      commandKey?: string,
    ) => Promise<{ id: string; revision: string; relatedId: string }>,
  ) {
    if (request.get('Idempotency-Key') === undefined)
      return this.execution.execute(request, operation, (context, actor) => work(context, actor));
    const result = await this.execution.executeCritical(
      request,
      operation,
      async () => intent(),
      async (context, command) => ({
        status,
        data: await work(context, command.accountId, command.key),
      }),
      async (_context, outcome) => outcome,
    );
    return result.data;
  }
  private normalizeItems(
    items: readonly CreateScheduleChangeDto['items'][number][],
    action?: 'ALLOCATE' | 'POSTPONE',
  ) {
    if (new Set(items.map((i) => uuid(i.matchId))).size !== items.length) throw invalid();
    const hasAllocation = items.map(
      (i) => i.proposedAt !== undefined || i.proposedStadiumId !== undefined,
    );
    const postpone = action === 'POSTPONE' || (!action && !hasAllocation[0]);
    if ((postpone && hasAllocation.some(Boolean)) || (!postpone && hasAllocation.some((v) => !v)))
      throw invalid();
    return items.map((i) => {
      if (BigInt(i.expectedMatchRevision) > 9223372036854775807n) throw invalid();
      if (postpone)
        return {
          matchId: uuid(i.matchId),
          expectedScheduleRevisionId: uuid(i.expectedScheduleRevisionId),
          expectedMatchRevision: BigInt(i.expectedMatchRevision),
          proposedAt: null as Date | null,
          proposedStadiumId: null as string | null,
        };
      if (!i.proposedAt || !i.proposedStadiumId) throw invalid();
      return {
        matchId: uuid(i.matchId),
        expectedScheduleRevisionId: uuid(i.expectedScheduleRevisionId),
        expectedMatchRevision: BigInt(i.expectedMatchRevision),
        proposedAt: parseScheduleInstant(i.proposedAt) as Date | null,
        proposedStadiumId: uuid(i.proposedStadiumId) as string | null,
      };
    });
  }
  private assertFutureAllocations(v: Version, now: Date) {
    if (v.action !== 'ALLOCATE') return;
    for (const item of v.items)
      if (
        (item.expectedScheduleRevision.allocationState !== 'ALLOCATED' ||
          item.proposedAt!.getTime() !== item.expectedScheduleRevision.scheduledAt?.getTime()) &&
        item.proposedAt! <= now
      )
        throw conflict('BASIS_CHANGED');
  }
  private patchIntentDigest(input: PatchScheduleChangeDto) {
    if (input.action && input.action !== 'ALLOCATE' && input.action !== 'POSTPONE') throw invalid();
    if (
      input.reason === undefined &&
      input.items === undefined &&
      input.supportingBasis === undefined
    )
      throw invalid();
    const payload: Record<string, unknown> = {
      ...(input.action !== undefined ? { action: input.action } : {}),
      ...(input.reason !== undefined ? { reason: businessText(input.reason, 'reason') } : {}),
      ...(input.supportingBasis !== undefined
        ? {
            supportingBasis:
              input.supportingBasis === null ? null : businessText(input.supportingBasis, 'reason'),
          }
        : {}),
    };
    if (input.items !== undefined)
      payload.items = this.normalizeItems(input.items, input.action)
        .map((i) => [
          i.matchId.toLowerCase(),
          i.expectedScheduleRevisionId.toLowerCase(),
          i.expectedMatchRevision.toString(),
          i.proposedAt?.toISOString() ?? null,
          i.proposedStadiumId?.toLowerCase() ?? null,
        ])
        .sort((a, b) => String(a[0]).localeCompare(String(b[0])));
    return digest(payload);
  }
  private async event(
    context: TransactionContext,
    actor: string,
    v: {
      id: string;
      caseId: string;
      seasonId: string;
      state: string;
      revision: bigint;
      reason?: string | null;
      supportingBasis?: string | null;
      contentDigest?: string;
      commandKey?: string;
    },
    action: AuditAction,
    before?: {
      state: string;
      revision: bigint;
      reason?: string | null;
      supportingBasis?: string | null;
      contentDigest?: string;
    },
    reason?: string,
  ) {
    await this.audit.append(context, {
      actor: { kind: 'ACCOUNT', accountId: actor },
      action,
      objectKind: 'ScheduleChangeCase',
      objectId: v.caseId,
      seasonId: v.seasonId,
      outcome: 'SUCCESS',
      ...(reason ? { reason } : {}),
      ...(before
        ? {
            before: {
              versionId: v.id,
              state: before.state,
              revision: before.revision.toString(),
              reason: before.reason ?? null,
              supportingBasis: before.supportingBasis ?? null,
              ...(before.contentDigest ? { contentDigest: before.contentDigest } : {}),
            },
          }
        : {}),
      after: {
        versionId: v.id,
        state: v.state,
        revision: v.revision.toString(),
        reason: v.reason ?? null,
        supportingBasis: v.supportingBasis ?? null,
        ...(v.contentDigest ? { contentDigest: v.contentDigest } : {}),
        ...(v.commandKey ? { commandKey: v.commandKey } : {}),
      },
    });
  }
  async validate(request: Request, requestId: string, input: ChangeVersionDto) {
    return this.guarded(() =>
      this.execution.execute(
        request,
        this.operation(undefined, requestId, false),
        async (context, actor) => {
          const v = await context.db.scheduleChangeVersion.findUnique({
            where: { id: input.versionId },
            include: relations,
          });
          if (!v || v.caseId !== requestId) throw missing();
          assertRevision(v.revision, input.expectedRevision);
          const { basis: _basis, ...result } = await this.validation(context, v, actor);
          void _basis;
          return result;
        },
      ),
    );
  }
  async decide(
    request: Request,
    requestId: string,
    state: 'WITHDRAWN' | 'RETURNED' | 'REJECTED',
    input: ScheduleDecisionDto | ScheduleReturnDto,
  ) {
    const reason =
      state === 'WITHDRAWN'
        ? undefined
        : businessText((input as ScheduleReturnDto).reason, 'reason');
    return this.guarded(() =>
      this.execution.execute(
        request,
        state === 'WITHDRAWN'
          ? this.operation(undefined, requestId, true)
          : this.decisionOperation(requestId, input.submittedVersionId),
        async (context, actor) => {
          const v = await this.load(
            context,
            requestId,
            input.submittedVersionId,
            input.expectedRevision,
          );
          if (v.state !== 'PENDING') throw conflict();
          if (state === 'WITHDRAWN' && v.preparedBy !== actor) throw denied();
          const { resolvedAt: now } = await resolveEffectiveRegulationWithInstant(
            context,
            v.seasonId,
            this.activation,
          );
          const saved = await context.db.scheduleChangeVersion.update({
            where: { id: v.id },
            data: {
              state,
              revision: { increment: 1 },
              ...(state === 'WITHDRAWN'
                ? {}
                : { decidedAt: now, decidedBy: actor, decisionReason: reason }),
            },
          });
          await context.db.scheduleChangeCase.update({
            where: { id: requestId },
            data: { currentDraftVersionId: null, revision: { increment: 1 }, updatedAt: now },
          });
          await this.event(context, actor, saved, `SCHEDULE_CHANGE_${state}`, v, reason);
          return { id: requestId, revision: saved.revision.toString(), relatedId: v.id };
        },
      ),
    );
  }
  async patch(request: Request, requestId: string, input: PatchScheduleChangeDto) {
    return this.guarded(() =>
      this.executeSave(
        request,
        this.operation(
          undefined,
          requestId,
          true,
          input.items
            ? { action: input.action ?? 'ALLOCATE', reason: input.reason ?? '', items: input.items }
            : undefined,
        ),
        200,
        () => ({
          action: 'SCHEDULE_CHANGE_EDITED',
          targetId: requestId,
          payload: {
            versionId: uuid(input.versionId),
            expectedRevision: input.expectedRevision,
            contentBasisDigest: this.patchIntentDigest(input),
          },
        }),
        async (context, actor, commandKey) => {
          const v = await this.load(context, requestId, input.versionId, input.expectedRevision);
          if (v.state !== 'DRAFT') throw conflict();
          if (input.action && input.action !== v.action) throw invalid();
          if (
            input.reason === undefined &&
            input.items === undefined &&
            input.supportingBasis === undefined
          )
            throw invalid();
          const normalized = this.normalize({
            action: v.action as 'ALLOCATE' | 'POSTPONE',
            reason: input.reason ?? v.reason!,
            supportingBasis:
              input.supportingBasis === undefined ? v.supportingBasis : input.supportingBasis,
            items:
              input.items ??
              v.items.map((i) => ({
                matchId: i.matchId,
                expectedScheduleRevisionId: i.expectedScheduleRevisionId,
                expectedMatchRevision: i.expectedMatchRevision.toString(),
                proposedAt: i.proposedAt?.toISOString(),
                proposedStadiumId: i.proposedStadiumId ?? undefined,
              })),
          });
          await this.checkItems(context, v.seasonId, normalized.items);
          const { resolvedAt: now } = await resolveEffectiveRegulationWithInstant(
            context,
            v.seasonId,
            this.activation,
          );
          if (input.items) {
            await context.db.scheduleChangeItem.deleteMany({ where: { changeVersionId: v.id } });
            await context.db.scheduleChangeItem.createMany({
              data: normalized.items.map((i) => ({
                ...i,
                seasonId: v.seasonId,
                changeVersionId: v.id,
              })),
            });
          }
          const saved = await context.db.scheduleChangeVersion.update({
            where: { id: v.id },
            data: {
              reason: normalized.reason,
              supportingBasis: normalized.supportingBasis,
              revision: { increment: 1 },
            },
          });
          await context.db.scheduleChangeVersionEditor.createMany({
            data: [{ versionId: v.id, accountId: actor, firstEditedAt: now }],
            skipDuplicates: true,
          });
          if (input.items) {
            const prior = new Map(v.items.map((i) => [i.matchId, i]));
            const next = new Map(normalized.items.map((i) => [i.matchId, i]));
            const fields = (item?: {
              expectedScheduleRevisionId: string;
              expectedMatchRevision: bigint;
              proposedAt: Date | null;
              proposedStadiumId: string | null;
            }) => ({
              present: !!item,
              expectedScheduleRevisionId: item?.expectedScheduleRevisionId ?? null,
              expectedMatchRevision: item?.expectedMatchRevision.toString() ?? null,
              proposedAt: item?.proposedAt?.toISOString() ?? null,
              proposedStadiumId: item?.proposedStadiumId ?? null,
            });
            for (const matchId of [...new Set([...prior.keys(), ...next.keys()])].sort()) {
              const before = { versionId: v.id, matchId, ...fields(prior.get(matchId)) },
                after = { versionId: v.id, matchId, ...fields(next.get(matchId)) };
              if (JSON.stringify(before) === JSON.stringify(after)) continue;
              await this.audit.append(context, {
                actor: { kind: 'ACCOUNT', accountId: actor },
                action: 'SCHEDULE_CHANGE_ITEM_UPDATED',
                objectKind: 'ScheduleChangeCase',
                objectId: requestId,
                seasonId: v.seasonId,
                outcome: 'SUCCESS',
                reason: normalized.reason,
                before,
                after,
              });
            }
          }
          await this.event(
            context,
            actor,
            { ...saved, contentDigest: savedContentDigest(normalized), commandKey },
            'SCHEDULE_CHANGE_EDITED',
            {
              ...v,
              contentDigest: savedContentDigest({
                action: v.action,
                reason: v.reason!,
                supportingBasis: v.supportingBasis,
                items: v.items,
              }),
            },
            normalized.reason,
          );
          return { id: requestId, revision: saved.revision.toString(), relatedId: v.id };
        },
      ),
    );
  }
  private async checkItems(
    context: TransactionContext,
    seasonId: string,
    items: ReturnType<ScheduleChangesService['normalize']>['items'],
  ) {
    const matches = await context.db.match.findMany({
      where: { seasonId, id: { in: items.map((i) => i.matchId) } },
      select: { id: true, revision: true, currentScheduleRevisionId: true },
    });
    const byId = new Map(matches.map((match) => [match.id, match]));
    for (const i of items) {
      const m = byId.get(i.matchId);
      if (!m) throw invalid();
      assertRevision(m.revision, i.expectedMatchRevision.toString());
      if (m.currentScheduleRevisionId !== i.expectedScheduleRevisionId)
        throw conflict('BASIS_CHANGED');
    }
  }
  async successor(request: Request, requestId: string, input: SuccessorScheduleChangeDto) {
    const normalized = this.normalize(input);
    const contentDigest = savedContentDigest(normalized);
    return this.guarded(() =>
      this.executeSave(
        request,
        this.operation(undefined, requestId, true, input),
        201,
        () => ({
          action: 'SCHEDULE_CHANGE_COPIED',
          targetId: requestId,
          payload: {
            predecessorVersionId: uuid(input.predecessorVersionId),
            expectedRevision: input.expectedRevision,
            contentBasisDigest: contentDigest,
          },
        }),
        async (context, actor, commandKey) => {
          const old = await context.db.scheduleChangeVersion.findUnique({
            where: { id: input.predecessorVersionId },
            include: relations,
          });
          if (!old || old.caseId !== requestId) throw missing();
          assertRevision(old.revision, input.expectedRevision);
          if (
            !['RETURNED', 'WITHDRAWN', 'REJECTED'].includes(old.state) ||
            old.changeCase.currentDraftVersionId ||
            old.changeCase.currentAcceptedVersionId
          )
            throw conflict();
          const latest = await context.db.scheduleChangeVersion.findFirstOrThrow({
            where: { caseId: requestId },
            orderBy: { versionNumber: 'desc' },
          });
          if (latest.id !== old.id) throw conflict();
          await this.checkItems(context, old.seasonId, normalized.items);
          const { resolvedAt: now } = await resolveEffectiveRegulationWithInstant(
            context,
            old.seasonId,
            this.activation,
          );
          const saved = await context.db.scheduleChangeVersion.create({
            data: {
              caseId: requestId,
              seasonId: old.seasonId,
              versionNumber: old.versionNumber + 1,
              preparedBy: actor,
              predecessorVersionId: old.id,
              action: normalized.action,
              reason: normalized.reason,
              supportingBasis: normalized.supportingBasis,
              createdAt: now,
              items: { create: normalized.items },
            },
          });
          await context.db.scheduleChangeVersionEditor.createMany({
            data: [...new Set([old.preparedBy, ...old.editors.map((e) => e.accountId)])].map(
              (accountId) => ({ accountId, versionId: saved.id, firstEditedAt: now }),
            ),
            skipDuplicates: true,
          });
          await context.db.scheduleChangeCase.update({
            where: { id: requestId },
            data: { currentDraftVersionId: saved.id, updatedAt: now, revision: { increment: 1 } },
          });
          await this.event(
            context,
            actor,
            { ...saved, contentDigest, commandKey },
            'SCHEDULE_CHANGE_COPIED',
            undefined,
            normalized.reason,
          );
          return { id: requestId, revision: saved.revision.toString(), relatedId: saved.id };
        },
      ),
    );
  }
  async list(request: Request, seasonId: string, query: Record<string, unknown>) {
    const page = this.page(query, 'createdAt:asc');
    return this.guarded(() =>
      this.execution.read(request, this.operation(seasonId, undefined, false), async (context) => {
        const rows = await context.db.scheduleChangeCase.findMany({
          where: { seasonId },
          orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
          skip: page.skip,
          take: page.take,
          include: { versions: { orderBy: [{ versionNumber: 'desc' }, { id: 'asc' }], take: 1 } },
        });
        return withPaginationMeta(
          rows.map((r) => ({
            id: r.id,
            revision: r.revision.toString(),
            createdAt: r.createdAt.toISOString(),
            currentDraftVersionId: r.currentDraftVersionId,
            currentAcceptedVersionId: r.currentAcceptedVersionId,
            version: r.versions[0]
              ? {
                  id: r.versions[0].id,
                  revision: r.versions[0].revision.toString(),
                  state: r.versions[0].state,
                  action: r.versions[0].action,
                  reason: r.versions[0].reason,
                }
              : null,
          })),
          {
            page: page.page,
            pageSize: page.pageSize,
            total: await context.db.scheduleChangeCase.count({ where: { seasonId } }),
          },
        );
      }),
    );
  }
  private page(query: Record<string, unknown>, sort: string) {
    const page = listQuery(query, [], [sort]);
    if (![20, 50, 100].includes(page.pageSize)) throw invalid();
    return page;
  }
  async history(request: Request, requestId: string, query: Record<string, unknown>) {
    const page = this.page(query, 'occurredAt:desc'),
      op = this.operation(undefined, requestId, false);
    return this.guarded(() =>
      this.execution.read(request, op, async (context, actor) => {
        const target = await context.db.scheduleChangeCase.findUniqueOrThrow({
          where: { id: requestId },
        });
        const result = await this.businessHistory.listWithin(
          context,
          actor,
          {
            kind: 'ScheduleChangeCase',
            id: requestId,
            seasonId: target.seasonId,
            locks: [
              { kind: 'season', key: target.seasonId, mode: 'shared' },
              { kind: 'scheduleChangeCase', key: requestId, mode: 'shared' },
            ],
            authorize: (c, a, n) => op.authorize(c, a, n),
          },
          { page: page.page, pageSize: page.pageSize },
        );
        const approvedVersionIds = result.items.flatMap((event) =>
          event.actionCode === 'SCHEDULE_CHANGE_APPROVED' &&
          typeof event.after?.versionId === 'string'
            ? [event.after.versionId]
            : [],
        );
        const revisions = await context.db.matchScheduleRevision.findMany({
          where: { changeVersionId: { in: approvedVersionIds }, seasonId: target.seasonId },
          orderBy: [{ matchId: 'asc' }, { number: 'asc' }],
          include: {
            changeOrigin: { include: { expectedScheduleRevision: true, decisionEvidence: true } },
          },
        });
        const projection = (r: (typeof revisions)[number]) => ({
          scheduleRevisionId: r.id,
          scheduledAt: r.scheduledAt?.toISOString() ?? null,
          stadiumId: r.stadiumId,
          allocationState: r.allocationState,
          officialSnapshot: r.officialSnapshot,
        });
        const events = result.items.map((event) => ({
          ...event,
          ...(event.actionCode === 'SCHEDULE_CHANGE_APPROVED'
            ? {
                allocations: revisions
                  .filter((r) => r.changeVersionId === event.after?.versionId)
                  .map((r) => ({
                    matchId: r.matchId,
                    before: {
                      scheduleRevisionId: r.changeOrigin!.expectedScheduleRevisionId,
                      scheduledAt:
                        r.changeOrigin!.expectedScheduleRevision.scheduledAt?.toISOString() ?? null,
                      stadiumId: r.changeOrigin!.expectedScheduleRevision.stadiumId,
                      allocationState: r.changeOrigin!.expectedScheduleRevision.allocationState,
                      officialSnapshot: r.changeOrigin!.expectedScheduleRevision.officialSnapshot,
                    },
                    after: projection(r),
                    noPlayEvidence: r.changeOrigin!.decisionEvidence
                      ? {
                          summary: r.changeOrigin!.decisionEvidence.summary,
                          reference: r.changeOrigin!.decisionEvidence.reference,
                          approverId: r.changeOrigin!.decisionEvidence.approverId,
                          checkedAt: r.changeOrigin!.decisionEvidence.checkedAt.toISOString(),
                        }
                      : null,
                  })),
              }
            : {}),
        }));
        return withPaginationMeta(events, {
          page: result.page,
          pageSize: result.pageSize,
          total: result.total,
        });
      }),
    );
  }
  private async guarded<T>(work: () => Promise<T>) {
    try {
      return await work();
    } catch (error) {
      if (error instanceof MissingLockResource) throw missing();
      throw error;
    }
  }
  private decisionOperation(requestId: string, versionId: string): HttpBusinessOperation {
    const op = this.operation(undefined, requestId, true);
    return {
      ...op,
      authorize: async (c, actor, now) => {
        const target = await c.db.scheduleChangeCase.findUnique({
          where: { id: requestId },
          include: {
            versions: { where: { id: uuid(versionId) }, include: { editors: true } },
          },
        });
        if (!target) throw missing();
        const v = target.versions[0];
        if (!v) throw missing();
        if (!(await this.canDecide(c, actor, v, now))) throw denied();
      },
    };
  }
  private async canDecide(
    context: TransactionContext,
    actor: string,
    v: { seasonId: string; preparedBy: string; editors: { accountId: string }[] },
    now: Date,
  ) {
    if (v.preparedBy === actor || v.editors.some((e) => e.accountId === actor)) return false;
    if (await hasSeasonRole(context.db, actor, ['SEASON_MANAGER'], v.seasonId)) return true;
    if (!(await hasSeasonRole(context.db, actor, ['SCHEDULING_OFFICER'], v.seasonId))) return false;
    const grants = await context.db.delegationGrant.findMany({
      where: {
        recipientId: actor,
        seasonId: v.seasonId,
        actionCode: 'APPROVE_SCHEDULE_ADJUSTMENT',
        revokedAt: null,
        terminatedAt: null,
        startsAt: { lte: now },
        endsAt: { gt: now },
      },
      select: { approvedVersion: { select: { case: { select: { proposerId: true } } } } },
    });
    for (const grant of grants)
      if (
        await hasSeasonRole(
          context.db,
          grant.approvedVersion.case.proposerId,
          ['SEASON_MANAGER'],
          v.seasonId,
        )
      )
        return true;
    return false;
  }
  private async load(
    context: TransactionContext,
    requestId: string,
    versionId: string,
    expectedRevision: string,
  ) {
    const v = await context.db.scheduleChangeVersion.findUnique({
      where: { id: uuid(versionId) },
      include: relations,
    });
    if (!v || v.caseId !== requestId) throw missing();
    assertRevision(v.revision, expectedRevision);
    if (v.changeCase.currentDraftVersionId !== v.id) throw conflict();
    return v;
  }
  private async basis(context: TransactionContext, v: Version, season: Season) {
    const clubs = [
      ...new Set(v.items.flatMap((i) => [i.match.homeClubId, i.match.awayClubId])),
    ].sort();
    const apps = await context.db.clubApplication.findMany({
      where: { seasonId: v.seasonId, clubId: { in: clubs } },
      orderBy: { clubId: 'asc' },
      select: { clubId: true, currentAcceptedVersionId: true },
    });
    return {
      season: [
        season.id,
        season.revision.toString(),
        season.currentRegulationVersionId,
        season.startDate.toISOString(),
        season.endDate.toISOString(),
      ],
      apps,
      items: v.items.map((i) => [
        i.matchId,
        i.match.revision.toString(),
        i.match.state,
        i.match.currentScheduleRevisionId,
        i.proposedStadium?.revision.toString() ?? null,
      ]),
    };
  }
  private async approvedOccupancy(
    context: TransactionContext,
    actor: string,
    kickoffs: number[],
    proposed: PlanningMinutes,
    clubs: string[],
    stadiums: string[],
    replacedMatchIds: string[],
  ): Promise<ApprovedAllocation[]> {
    const { _max: frozen } = await context.db.regulationVersion.aggregate({
      where: { scheduleVersions: { some: { currentApprovedFor: { some: {} } } } },
      _max: { plannedMinutes: true, preparationMinutes: true, releaseMinutes: true },
    });
    // The widest Stadium window also covers Club use. The validator checks each exact interval.
    const earliest = new Date(
      Math.min(...kickoffs) -
        (proposed.preparationMinutes +
          (frozen.plannedMinutes ?? 0) +
          (frozen.releaseMinutes ?? 0)) *
          60000,
    );
    const latest = new Date(
      Math.max(...kickoffs) +
        (proposed.plannedMinutes + proposed.releaseMinutes + (frozen.preparationMinutes ?? 0)) *
          60000,
    );
    const matches = await context.db.match.findMany({
      where: {
        id: { notIn: replacedMatchIds },
        currentScheduleRevision: {
          allocationState: 'ALLOCATED',
          scheduledAt: { gte: earliest, lte: latest },
        },
        OR: [
          { homeClubId: { in: clubs } },
          { awayClubId: { in: clubs } },
          { currentScheduleRevision: { stadiumId: { in: stadiums } } },
        ],
      },
      include: {
        round: true,
        currentScheduleRevision: true,
        approvedDraftItem: { include: { version: { include: { regulationVersion: true } } } },
      },
    });
    const approved: ApprovedAllocation[] = [];
    const readableBySeason = new Map<string, boolean>();
    for (const m of matches) {
      const r = m.currentScheduleRevision!,
        rule = m.approvedDraftItem.version.regulationVersion;
      if (!rule || !r.scheduledAt || !r.stadiumId) throw conflict('BASIS_CHANGED');
      let readable = readableBySeason.get(m.seasonId);
      if (readable === undefined) {
        readable = await hasSeasonRole(
          context.db,
          actor,
          ['SCHEDULING_OFFICER', 'SEASON_MANAGER'],
          m.seasonId,
        );
        readableBySeason.set(m.seasonId, readable);
      }
      approved.push({
        id: m.id,
        matchId: m.id,
        homeClubId: m.homeClubId,
        awayClubId: m.awayClubId,
        roundNumber: m.round.number,
        scheduledAt: r.scheduledAt.toISOString(),
        stadiumId: r.stadiumId,
        planning: planning(rule),
        label: approvedFixtureLabel(r.officialSnapshot, m.round.number),
        readable,
      });
    }
    return approved;
  }
  private async validation(context: TransactionContext, v: Version, actor: string) {
    const season = await context.db.season.findUniqueOrThrow({ where: { id: v.seasonId } });
    if (!season.currentRegulationVersionId) throw conflict('BASIS_CHANGED');
    const results = await this.dependencies.read('targetMatchResults', context, {
      seasonId: v.seasonId,
      matchIds: v.items.map((item) => item.matchId),
    });
    if (results.status !== 'KNOWN')
      throw new ApplicationError(
        503,
        'DEPENDENCY_UNAVAILABLE',
        'Chưa thể xác minh điều kiện kết quả chính thức của các trận.',
      );
    // Started/ended states retain the existing per-fixture STATE_CONFLICT findings below.
    // The official-history gate remains scoped to these exact target Matches.
    const resultsByMatchId = new Map(results.facts.matches.map((match) => [match.matchId, match]));
    for (const item of v.items) {
      const targetResult = resultsByMatchId.get(item.matchId);
      if (
        !targetResult ||
        targetResult.state !== item.match.state ||
        targetResult.revision !== item.match.revision.toString()
      )
        throw new ApplicationError(
          503,
          'DEPENDENCY_UNAVAILABLE',
          'Chưa thể xác minh điều kiện kết quả chính thức của các trận.',
        );
    }
    const officialMatches = new Set(
      results.facts.matches
        .filter((match) => match.officialReportVersionId)
        .map((match) => match.matchId),
    );
    const initial = await context.db.scheduleCase.findUniqueOrThrow({
      where: { seasonId: v.seasonId },
      include: {
        currentApprovedVersion: {
          include: {
            regulationVersion: true,
            participationBasis: { select: { club: { select: { id: true, code: true } } } },
          },
        },
      },
    });
    const initialVersion = initial.currentApprovedVersion;
    if (!initialVersion?.regulationVersion) throw conflict('BASIS_CHANGED');
    const proposedPlanning = planning(initialVersion.regulationVersion);
    const kickoffs = v.items.flatMap((i) => (i.proposedAt ? [i.proposedAt.getTime()] : []));
    const clubs = [...new Set(v.items.flatMap((i) => [i.match.homeClubId, i.match.awayClubId]))];
    const stadiums = [
      ...new Set(v.items.flatMap((i) => (i.proposedStadiumId ? [i.proposedStadiumId] : []))),
    ];
    const replacedMatchIds = v.items.map((i) => i.matchId);
    const approved = kickoffs.length
      ? await this.approvedOccupancy(
          context,
          actor,
          kickoffs,
          proposedPlanning,
          clubs,
          stadiums,
          replacedMatchIds,
        )
      : [];
    const now = await context.now();
    const mappedItems = v.items.map((i) => ({
      id: i.id,
      matchId: i.matchId,
      homeClubId: i.match.homeClubId,
      awayClubId: i.match.awayClubId,
      roundNumber: i.match.round.number,
      label: approvedFixtureLabel(
        i.expectedScheduleRevision.officialSnapshot,
        i.match.round.number,
      ),
      scheduledAt: v.action === 'POSTPONE' ? null : (i.proposedAt?.toISOString() ?? null),
      stadiumId: v.action === 'POSTPONE' ? null : i.proposedStadiumId,
    }));
    const result =
      v.action === 'POSTPONE'
        ? (() => {
            const clubCodes = new Map(
              initialVersion.participationBasis.map((b) => [
                uuid(b.club.id),
                b.club.code.trim().toUpperCase(),
              ]),
            );
            const textOrder = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);
            return {
              totalFixtures: mappedItems.length,
              errorCount: 0,
              warningCount: 0,
              isComplete: mappedItems.length > 0,
              isValid: true,
              generalFindings: [] as ReturnType<typeof validateSchedule>['generalFindings'],
              fixtures: mappedItems
                .map((item) => ({
                  ...item,
                  findings: [] as ReturnType<typeof validateSchedule>['generalFindings'],
                }))
                .sort(
                  (a, b) =>
                    a.roundNumber - b.roundNumber ||
                    textOrder(
                      clubCodes.get(a.homeClubId) ?? a.homeClubId,
                      clubCodes.get(b.homeClubId) ?? b.homeClubId,
                    ) ||
                    textOrder(a.id, b.id),
                ),
            };
          })()
        : validateSchedule({
            items: mappedItems,
            planning: proposedPlanning,
            homeClubCodes: initialVersion.participationBasis.map((basis) => basis.club),
            now,
            seasonStart: season.startDate.toISOString().slice(0, 10),
            seasonEnd: season.endDate.toISOString().slice(0, 10),
            approved,
            replacedMatchIds,
          });
    for (const i of v.items) {
      const findings = result.fixtures.find((f) => f.id === i.id)!.findings;
      if (officialMatches.has(i.matchId))
        findings.push({
          field: 'state',
          code: 'STATE_CONFLICT',
          message: 'Trận đã có kết quả chính thức; không được điều chỉnh lịch.',
          severity: 'ERROR',
        });
      if (
        i.match.currentScheduleRevisionId !== i.expectedScheduleRevisionId ||
        i.match.revision !== i.expectedMatchRevision
      )
        findings.push({
          field: 'basis',
          code: 'BASIS_CHANGED',
          message: 'Lịch hiện tại đã thay đổi; cần lập phiên bản mới.',
          severity: 'ERROR',
        });
      if (v.action === 'POSTPONE') {
        if (
          i.match.state !== 'NOT_STARTED' ||
          i.match.currentScheduleRevision?.allocationState !== 'ALLOCATED'
        )
          findings.push({
            field: 'state',
            code: 'STATE_CONFLICT',
            message: 'Chỉ được hoãn trận chưa thi đấu đang có lịch phân bổ.',
            severity: 'ERROR',
          });
        continue;
      }
      const isContinuousAllocation =
        i.match.state === 'NOT_STARTED' &&
        i.match.currentScheduleRevision?.allocationState === 'ALLOCATED' &&
        i.expectedScheduleRevision.allocationState === 'ALLOCATED';
      const isReturnFromPostponed =
        i.match.state === 'POSTPONED' &&
        i.match.currentScheduleRevision?.allocationState === 'RELEASED' &&
        i.expectedScheduleRevision.allocationState === 'RELEASED';
      if (!isContinuousAllocation && !isReturnFromPostponed)
        findings.push({
          field: 'state',
          code: 'STATE_CONFLICT',
          message: 'Trận không còn đủ điều kiện điều chỉnh hoặc xếp lịch lại.',
          severity: 'ERROR',
        });
      if (
        i.proposedStadium?.discontinuedAt &&
        !(
          isContinuousAllocation &&
          i.match.currentScheduleRevision!.stadiumId === i.proposedStadiumId
        )
      )
        findings.push({
          field: 'proposedStadiumId',
          code: 'MASTER_DISCONTINUED',
          message: 'Sân đã ngừng sử dụng cho phân bổ mới.',
          severity: 'ERROR',
        });
      if (
        isContinuousAllocation &&
        i.proposedAt?.getTime() === i.expectedScheduleRevision.scheduledAt?.getTime()
      ) {
        const index = findings.findIndex((f) => f.code === 'KICKOFF_NOT_FUTURE');
        if (index >= 0) findings.splice(index, 1);
        if (i.proposedStadiumId === i.expectedScheduleRevision.stadiumId)
          findings.push({
            field: 'items',
            code: 'NO_ADJUSTMENT',
            message: 'Trận chưa có thay đổi phân bổ.',
            severity: 'ERROR',
          });
      }
    }
    const basis = await this.basis(context, v, season),
      currentBasisDigest = digest(basis);
    if (v.reviewedBasisSnapshot && digest(v.reviewedBasisSnapshot) !== currentBasisDigest)
      result.generalFindings.push({
        field: 'basis',
        code: 'BASIS_CHANGED',
        message: 'Cơ sở đã submit thay đổi; cần xem xét phiên bản mới.',
        severity: 'ERROR',
      });
    const errorCount = [
      ...result.generalFindings,
      ...result.fixtures.flatMap((f) => f.findings),
    ].filter((f) => f.severity === 'ERROR').length;
    return {
      ...result,
      errorCount,
      isValid: errorCount === 0,
      versionId: v.id,
      revision: v.revision.toString(),
      currentBasisDigest,
      basis,
    };
  }
  private async recheckCommitment(context: TransactionContext, seasonId: string) {
    const beforeLookup = await context.recheckAuthority();
    const waitingEffectiveAt = await this.activation.requireResolvedBasis(
      context,
      seasonId,
      beforeLookup,
    );
    const now = await context.recheckAuthority();
    // The season lock keeps the waiting version stable, but time can advance during the lookup.
    if (waitingEffectiveAt && waitingEffectiveAt <= now) throw unresolvedRegulationBasis();
    return now;
  }

  async submit(request: Request, requestId: string, input: ChangeVersionDto) {
    return this.guarded(() =>
      this.execution.execute(
        request,
        this.operation(undefined, requestId, true),
        async (context, actor) => {
          const v = await this.load(context, requestId, input.versionId, input.expectedRevision);
          if (v.state !== 'DRAFT') throw conflict();
          await resolveEffectiveRegulationWithInstant(context, v.seasonId, this.activation);
          const validation = await this.validation(context, v, actor);
          if (!validation.isValid) throw conflict('BASIS_CHANGED');
          const now = await this.recheckCommitment(context, v.seasonId);
          this.assertFutureAllocations(v, now);
          const saved = await context.db.scheduleChangeVersion.update({
            where: { id: v.id },
            data: {
              state: 'PENDING',
              submittedAt: now,
              reviewedBasisSnapshot: validation.basis,
              revision: { increment: 1 },
            },
          });
          await this.event(context, actor, saved, 'SCHEDULE_CHANGE_SUBMITTED', v, v.reason!);
          return { id: requestId, revision: saved.revision.toString(), relatedId: v.id };
        },
      ),
    );
  }
  async approve(request: Request, requestId: string, input: ApproveScheduleChangeDto) {
    const acknowledged = input.acknowledgedOutsideSeasonItemIds.map(uuid).sort();
    const submittedVersionId = uuid(input.submittedVersionId);
    const decisionEvidenceDigest = this.receipts.schedulingEvidenceDigest({
      acknowledgedOutsideSeasonItemIds: acknowledged,
      noPlayEvidence: input.noPlayEvidence,
    });
    const evidence = input.noPlayEvidence.map((e) => {
      const summary = businessText(e.summary, 'reason');
      const reference = e.reference === undefined ? null : businessText(e.reference, 'reason');
      if (reference && [...reference].length > 500) throw invalid();
      return { matchId: uuid(e.matchId), summary, reference };
    });
    return this.guarded(async () => {
      const result = await this.execution.executeCritical(
        request,
        this.decisionOperation(requestId, input.submittedVersionId),
        {
          action: 'SCHEDULE_CHANGE_APPROVED',
          targetId: submittedVersionId,
          payload: {
            expectedRevision: input.expectedRevision,
            submittedVersionId,
            reviewedContentDigest: input.reviewedContentDigest,
            reviewedBasisDigest: input.reviewedBasisDigest,
            decisionEvidenceDigest,
          },
        },
        async (context, command) => {
          const v = await this.load(
            context,
            requestId,
            input.submittedVersionId,
            input.expectedRevision,
          );
          if (v.state !== 'PENDING') throw conflict();
          await resolveEffectiveRegulationWithInstant(context, v.seasonId, this.activation);
          const validation = await this.validation(context, v, command.accountId);
          if (
            !validation.isValid ||
            content(v) !== input.reviewedContentDigest ||
            validation.currentBasisDigest !== input.reviewedBasisDigest
          )
            throw conflict('BASIS_CHANGED');
          const outside = validation.fixtures
            .filter((f) => f.findings.some((x) => x.code === 'OUTSIDE_SEASON'))
            .map((f) => f.id)
            .sort();
          if (JSON.stringify(outside) !== JSON.stringify(acknowledged))
            throw conflict('BASIS_CHANGED');
          const now = await this.recheckCommitment(context, v.seasonId);
          if (evidence.some((e) => !v.items.some((i) => i.matchId === e.matchId))) throw invalid();
          for (const i of v.items)
            if (
              i.expectedScheduleRevision.scheduledAt &&
              i.expectedScheduleRevision.scheduledAt <= now &&
              !evidence.some((e) => e.matchId === i.matchId)
            )
              throw conflict('BASIS_CHANGED', 'Cần xác nhận hiện tại rằng trận chưa thi đấu.');
          this.assertFutureAllocations(v, now);
          const saved = await context.db.scheduleChangeVersion.update({
            where: { id: v.id },
            data: {
              state: 'APPROVED',
              decidedBy: command.accountId,
              decidedAt: now,
              revision: { increment: 1 },
            },
          });
          for (const e of evidence)
            await context.db.scheduleChangeDecisionEvidence.create({
              data: {
                ...e,
                versionId: v.id,
                approverId: command.accountId,
                checkedAt: now,
                createdAt: now,
              },
            });
          for (const i of v.items) {
            const before = i.expectedScheduleRevision.officialSnapshot as Prisma.JsonObject;
            const postpone = v.action === 'POSTPONE';
            const revision = await context.db.matchScheduleRevision.create({
              data: {
                seasonId: v.seasonId,
                matchId: i.matchId,
                number: i.expectedScheduleRevision.number + 1,
                scheduledAt: postpone ? i.expectedScheduleRevision.scheduledAt : i.proposedAt,
                stadiumId: postpone ? i.expectedScheduleRevision.stadiumId : i.proposedStadiumId,
                allocationState: postpone ? 'RELEASED' : 'ALLOCATED',
                changeVersionId: v.id,
                createdAt: now,
                officialSnapshot: {
                  schemaVersion: 1,
                  source: {
                    initialVersionId: i.match.initialVersionId,
                    approvedDraftItemId: i.match.approvedDraftItemId,
                    changeVersionId: v.id,
                  },
                  homeClub: before.homeClub!,
                  awayClub: before.awayClub!,
                  stadium: postpone
                    ? before.stadium!
                    : {
                        id: i.proposedStadium!.id,
                        code: i.proposedStadium!.code,
                        name: i.proposedStadium!.name,
                      },
                },
              },
            });
            await context.db.match.update({
              where: { id: i.matchId },
              data: {
                state: postpone ? 'POSTPONED' : 'NOT_STARTED',
                currentScheduleRevisionId: revision.id,
                revision: { increment: 1 },
                updatedAt: now,
              },
            });
          }
          await context.db.scheduleChangeCase.update({
            where: { id: requestId },
            data: {
              currentDraftVersionId: null,
              currentAcceptedVersionId: v.id,
              revision: { increment: 1 },
              updatedAt: now,
            },
          });
          if (acknowledged.length) {
            const season = await context.db.season.findUniqueOrThrow({
              where: { id: v.seasonId },
              select: { revision: true, startDate: true, endDate: true },
            });
            for (const itemId of acknowledged)
              await this.audit.append(context, {
                actor: { kind: 'ACCOUNT', accountId: command.accountId },
                action: 'SCHEDULE_CHANGE_OUTSIDE_SEASON_ACKNOWLEDGED',
                objectKind: 'ScheduleChangeCase',
                objectId: requestId,
                seasonId: v.seasonId,
                outcome: 'SUCCESS',
                after: {
                  versionId: v.id,
                  itemId,
                  seasonRevision: season.revision.toString(),
                  startDate: season.startDate.toISOString().slice(0, 10),
                  endDate: season.endDate.toISOString().slice(0, 10),
                  reviewedContentDigest: input.reviewedContentDigest,
                  reviewedBasisDigest: input.reviewedBasisDigest,
                },
              });
          }
          await this.audit.append(context, {
            actor: { kind: 'ACCOUNT', accountId: command.accountId },
            action: 'SCHEDULE_CHANGE_APPROVED',
            objectKind: 'ScheduleChangeCase',
            objectId: requestId,
            seasonId: v.seasonId,
            outcome: 'SUCCESS',
            reason: v.reason!,
            before: { versionId: v.id, state: v.state, revision: v.revision.toString() },
            after: {
              versionId: v.id,
              state: saved.state,
              revision: saved.revision.toString(),
              reviewedContentDigest: input.reviewedContentDigest,
              reviewedBasisDigest: input.reviewedBasisDigest,
              decisionEvidenceDigest,
            },
          });
          return {
            status: 200,
            data: { id: requestId, revision: saved.revision.toString(), relatedId: v.id },
          };
        },
        async (_context, outcome) => outcome,
      );
      return result.data;
    });
  }
  private normalize(input: CreateScheduleChangeDto) {
    if (input.action !== 'ALLOCATE' && input.action !== 'POSTPONE') throw invalid();
    return {
      action: input.action,
      reason: businessText(input.reason, 'reason'),
      supportingBasis:
        input.supportingBasis == null ? null : businessText(input.supportingBasis, 'reason'),
      items: this.normalizeItems(input.items, input.action),
    };
  }
  async create(request: Request, seasonId: string, input: CreateScheduleChangeDto) {
    const normalized = this.normalize(input);
    const contentDigest = savedContentDigest(normalized);
    return this.guarded(() =>
      this.executeSave(
        request,
        this.operation(seasonId, undefined, true, input),
        201,
        () => ({
          action: 'SCHEDULE_CHANGE_CREATED',
          targetId: seasonId,
          payload: { contentBasisDigest: contentDigest },
        }),
        async (context, actor, commandKey) => {
          if (
            !(await context.db.scheduleCase.count({
              where: { seasonId, currentApprovedVersionId: { not: null } },
            }))
          )
            throw conflict();
          await this.checkItems(context, seasonId, normalized.items);
          const { resolvedAt: now } = await resolveEffectiveRegulationWithInstant(
            context,
            seasonId,
            this.activation,
          );
          const id = randomUUID();
          await context.db.scheduleChangeCase.create({ data: { id, seasonId, updatedAt: now } });
          const v = await context.db.scheduleChangeVersion.create({
            data: {
              caseId: id,
              seasonId,
              versionNumber: 1,
              preparedBy: actor,
              action: normalized.action,
              reason: normalized.reason,
              supportingBasis: normalized.supportingBasis,
              createdAt: now,
              items: { create: normalized.items },
            },
          });
          await context.db.scheduleChangeCase.update({
            where: { id },
            data: { currentDraftVersionId: v.id },
          });
          await this.event(
            context,
            actor,
            { ...v, contentDigest, commandKey },
            'SCHEDULE_CHANGE_CREATED',
            undefined,
            normalized.reason,
          );
          return { id, revision: v.revision.toString(), relatedId: v.id };
        },
      ),
    );
  }
  private project(v: Version) {
    return {
      id: v.id,
      revision: v.revision.toString(),
      versionNumber: v.versionNumber,
      state: v.state,
      action: v.action,
      reason: v.reason,
      supportingBasis: v.supportingBasis,
      preparedBy: v.preparedBy,
      editorIds: v.editors.map((e) => e.accountId),
      predecessorVersionId: v.predecessorVersionId,
      submittedAt: v.submittedAt?.toISOString() ?? null,
      decidedAt: v.decidedAt?.toISOString() ?? null,
      decidedBy: v.decidedBy,
      decisionReason: v.decisionReason,
      noPlayEvidence: v.items.flatMap((i) =>
        i.decisionEvidence
          ? [
              {
                matchId: i.matchId,
                summary: i.decisionEvidence.summary,
                reference: i.decisionEvidence.reference,
                approverId: i.decisionEvidence.approverId,
                checkedAt: i.decisionEvidence.checkedAt.toISOString(),
              },
            ]
          : [],
      ),
      items: v.items.map((i) => {
        const frozenProposedStadium =
          v.state === 'APPROVED' && v.action !== 'POSTPONE' && i.resultingRevisions[0]
            ? readOfficialSnapshotDescriptors(i.resultingRevisions[0].officialSnapshot).stadium
            : null;
        return {
          id: i.id,
          matchId: i.matchId,
          expectedScheduleRevisionId: i.expectedScheduleRevisionId,
          label: approvedFixtureLabel(
            i.expectedScheduleRevision.officialSnapshot,
            i.match.round.number,
          ),
          roundNumber: i.match.round.number,
          expectedMatchRevision: i.expectedMatchRevision.toString(),
          proposedAt: i.proposedAt?.toISOString() ?? null,
          proposedStadiumId: i.proposedStadiumId,
          proposedStadium:
            v.action === 'POSTPONE'
              ? null
              : (frozenProposedStadium ??
                (i.proposedStadium
                  ? {
                      id: i.proposedStadium.id,
                      code: i.proposedStadium.code,
                      name: i.proposedStadium.name,
                    }
                  : null)),
          current: i.match.currentScheduleRevision
            ? {
                id: i.matchId,
                revision: i.match.revision.toString(),
                state: i.match.state,
                scheduleRevisionId: i.match.currentScheduleRevision.id,
                allocationState: i.match.currentScheduleRevision.allocationState,
                scheduledAt: i.match.currentScheduleRevision.scheduledAt?.toISOString() ?? null,
                stadium: readOfficialSnapshotDescriptors(
                  i.match.currentScheduleRevision.officialSnapshot,
                ).stadium,
              }
            : null,
          before: {
            scheduledAt: i.expectedScheduleRevision.scheduledAt?.toISOString() ?? null,
            stadiumId: i.expectedScheduleRevision.stadiumId,
            allocationState: i.expectedScheduleRevision.allocationState,
            snapshot: i.expectedScheduleRevision.officialSnapshot,
          },
        };
      }),
    };
  }
  async detail(request: Request, requestId: string) {
    return this.guarded(() =>
      this.execution.read(
        request,
        this.operation(undefined, requestId, false),
        async (context, actor) => {
          const found = await context.db.scheduleChangeCase.findUniqueOrThrow({
            where: { id: requestId },
            include: {
              versions: { orderBy: [{ versionNumber: 'asc' }, { id: 'asc' }], include: relations },
            },
          });
          const versions = [];
          const competing = await context.db.scheduleChangeItem.findMany({
            where: {
              seasonId: found.seasonId,
              matchId: {
                in: [...new Set(found.versions.flatMap((v) => v.items.map((i) => i.matchId)))],
              },
              version: { state: 'PENDING', caseId: { not: found.id } },
            },
            select: { matchId: true },
            distinct: ['matchId'],
            orderBy: { matchId: 'asc' },
          });
          const people = await context.db.account.findMany({
            where: {
              id: {
                in: [
                  ...new Set(
                    found.versions.flatMap((v) => [
                      v.preparedBy,
                      ...v.editors.map((e) => e.accountId),
                    ]),
                  ),
                ],
              },
            },
            select: { id: true, fullName: true, personnelCode: true },
          });
          const season = await context.db.season.findUniqueOrThrow({
            where: { id: found.seasonId },
          });
          for (const v of found.versions) {
            const editable =
              v.state === 'DRAFT' &&
              (await hasSeasonRole(context.db, actor, ['SCHEDULING_OFFICER'], v.seasonId));
            versions.push({
              ...this.project(v),
              preparedByPerson: people.find((p) => p.id === v.preparedBy) ?? null,
              contributors: people.filter(
                (p) => p.id === v.preparedBy || v.editors.some((e) => e.accountId === p.id),
              ),
              reviewedContentDigest: content(v),
              currentBasisDigest: digest(await this.basis(context, v, season)),
              capabilities: {
                canApprove:
                  v.state === 'PENDING' &&
                  (await this.canDecide(context, actor, v, await context.now())),
                canEdit: editable,
                canSubmit: editable,
                canWithdraw:
                  v.state === 'PENDING' &&
                  v.preparedBy === actor &&
                  (await hasSeasonRole(context.db, actor, ['SCHEDULING_OFFICER'], v.seasonId)),
                canCreateSuccessor:
                  !found.currentDraftVersionId &&
                  !found.currentAcceptedVersionId &&
                  v.id === found.versions.at(-1)?.id &&
                  ['RETURNED', 'WITHDRAWN', 'REJECTED'].includes(v.state) &&
                  (await hasSeasonRole(context.db, actor, ['SCHEDULING_OFFICER'], v.seasonId)),
              },
            });
          }
          return {
            id: found.id,
            seasonId: found.seasonId,
            revision: found.revision.toString(),
            currentDraftVersionId: found.currentDraftVersionId,
            currentAcceptedVersionId: found.currentAcceptedVersionId,
            versions,
            version: versions.at(-1),
            competingMatchIds: competing.map((i) => i.matchId),
          };
        },
      ),
    );
  }
}
