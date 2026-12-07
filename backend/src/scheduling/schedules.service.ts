import type { Request } from 'express';
import { createHash, randomUUID } from 'node:crypto';
import type { Prisma } from '../generated/prisma/client';
import type { AuditWriterService } from '../audit/audit-writer.service';
import type { BusinessHistoryService } from '../audit/business-history.service';
import {
  assertRevision,
  businessText,
  conflict,
  denied,
  invalid,
  listQuery,
  missing,
  uuid,
} from '../identity-access/accounts.dto';
import { hasSeasonRole } from '../identity-access/authority.policy';
import type {
  HttpBusinessExecutionAdapter,
  HttpBusinessOperation,
} from '../platform/http-business-execution';
import { assertAvailableForNewUse } from '../platform/master-availability';
import { withPaginationMeta } from '../platform/response-envelope.interceptor';
import {
  MissingLockResource,
  type LockResource,
  type TransactionContext,
} from '../platform/transaction-context';
import type { RegulationActivationService } from '../season-regulations/regulation-activation.service';
import { CommandReceiptService } from '../platform/command-receipt.service';
import {
  discoverSeasonWithDueRules,
  resolveEffectiveRegulationWithInstant,
} from '../season-regulations/season-write-context';
import { generateFixtures } from './fixture-generator';
import { approvedFixtureLabel } from './schedule-descriptors';
import {
  readApprovedVersionDescriptors,
  readApplicationHomeStadium,
  readOfficialSnapshotDescriptors,
} from './schedule-projection';
import type {
  ApproveScheduleDto,
  CreateScheduleDto,
  PatchScheduleDto,
  RegenerateScheduleDto,
  ScheduleDecisionDto,
  ScheduleReturnDto,
} from './schedules.dto';
import {
  parseScheduleInstant,
  validateSchedule,
  type ApprovedAllocation,
  type PlanningMinutes,
} from './schedule-validation';

const versionRelations = {
  scheduleCase: true,
  participationBasis: {
    include: {
      club: {
        select: {
          id: true,
          code: true,
          name: true,
          abbreviation: true,
          revision: true,
          discontinuedAt: true,
        },
      },
      homeStadium: { select: { id: true, code: true, name: true } },
    },
  },
  draftItems: {
    orderBy: [{ roundNumber: 'asc' }, { homeBasis: { club: { code: 'asc' } } }, { id: 'asc' }],
    include: {
      stadium: {
        select: { id: true, code: true, name: true, revision: true, discontinuedAt: true },
      },
    },
  },
  editors: { orderBy: { accountId: 'asc' } },
} satisfies Prisma.ScheduleVersionInclude;
type SavedVersion = Prisma.ScheduleVersionGetPayload<{ include: typeof versionRelations }>;
function schedulePage(
  query: Record<string, unknown>,
  filters: readonly string[],
  sorts: readonly string[],
) {
  const page = listQuery(query, filters, sorts);
  if (![20, 50, 100].includes(page.pageSize)) throw invalid();
  return page;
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
    throw conflict('BASIS_CHANGED', 'Thiếu thông số lập lịch đã duyệt.');
  return {
    plannedMinutes: rule.plannedMinutes,
    preparationMinutes: rule.preparationMinutes,
    releaseMinutes: rule.releaseMinutes,
  };
}

async function requireReader(context: TransactionContext, accountId: string, seasonId: string) {
  if (
    !(await hasSeasonRole(
      context.db,
      accountId,
      ['SCHEDULING_OFFICER', 'SEASON_MANAGER'],
      seasonId,
    ))
  )
    throw missing();
}
async function requireOfficer(context: TransactionContext, accountId: string, seasonId: string) {
  if (!(await hasSeasonRole(context.db, accountId, ['SCHEDULING_OFFICER'], seasonId)))
    throw denied();
}
async function isIndependentInitialApprover(
  db: Prisma.TransactionClient,
  actor: string,
  version: {
    seasonId: string;
    preparedBy: string;
    editors: { accountId: string }[];
  },
) {
  return (
    version.preparedBy !== actor &&
    !version.editors.some((e) => e.accountId === actor) &&
    (await hasSeasonRole(db, actor, ['SEASON_MANAGER'], version.seasonId))
  );
}
function summary(
  v: Omit<SavedVersion, 'draftItems' | 'participationBasis'> & {
    draftItems?: { length: number };
    _count?: { draftItems: number };
  },
) {
  return {
    id: v.id,
    seasonId: v.seasonId,
    caseId: v.caseId,
    versionNumber: v.versionNumber,
    revision: v.revision.toString(),
    state: v.state,
    predecessorVersionId: v.predecessorVersionId,
    replacementReason: v.replacementReason,
    preparedBy: v.preparedBy,
    createdAt: v.createdAt.toISOString(),
    algorithmVersion: v.algorithmVersion,
    inputOrder: v.inputOrderSnapshot,
    regulationVersionId: v.regulationVersionId,
    currentDraftVersionId: v.scheduleCase.currentDraftVersionId,
    currentApprovedVersionId: v.scheduleCase.currentApprovedVersionId,
    editorIds: v.editors.map((e) => e.accountId),
    submittedAt: v.submittedAt?.toISOString() ?? null,
    decidedAt: v.decidedAt?.toISOString() ?? null,
    decidedBy: v.decidedBy,
    decisionReason: v.decisionReason,
    totalFixtures: v._count?.draftItems ?? v.draftItems?.length ?? 0,
  };
}
function allocation(
  v: SavedVersion,
  item: SavedVersion['draftItems'][number],
  frozen = readApprovedVersionDescriptors(v.officialSnapshot),
) {
  const home = v.participationBasis.find((b) => b.clubId === item.homeClubId)!.club;
  const away = v.participationBasis.find((b) => b.clubId === item.awayClubId)!.club;
  const homeName = frozen.clubsById.get(item.homeClubId)?.name ?? home.name;
  const awayName = frozen.clubsById.get(item.awayClubId)?.name ?? away.name;
  const stadium = item.stadiumId
    ? (frozen.stadiumsById.get(item.stadiumId) ??
      (item.stadium
        ? { id: item.stadium.id, code: item.stadium.code, name: item.stadium.name }
        : null))
    : null;
  return {
    id: item.id,
    label: `Vòng ${item.roundNumber}: ${homeName} – ${awayName}`,
    roundNumber: item.roundNumber,
    homeClubId: item.homeClubId,
    awayClubId: item.awayClubId,
    homeClubCode: home.code,
    homeClubName: homeName,
    awayClubCode: away.code,
    awayClubName: awayName,
    scheduledAt: item.scheduledAt?.toISOString() ?? null,
    stadiumId: item.stadiumId,
    stadium,
  };
}

function contentDigest(v: SavedVersion) {
  return createHash('sha256')
    .update(
      JSON.stringify({
        id: v.id,
        regulationVersionId: v.regulationVersionId,
        algorithmVersion: v.algorithmVersion,
        inputOrder: v.inputOrderSnapshot,
        basis: v.participationBasis
          .map((b) => [
            b.clubId,
            b.clubApplicationId,
            b.approvedApplicationVersionId,
            b.homeStadiumId,
          ])
          .sort((a, b) => a[0].localeCompare(b[0])),
        items: v.draftItems
          .map((i) => [
            i.id,
            i.roundNumber,
            i.homeClubId,
            i.awayClubId,
            i.scheduledAt?.toISOString() ?? null,
            i.stadiumId,
          ])
          .sort((a, b) => String(a[0]).localeCompare(String(b[0]))),
      }),
    )
    .digest('hex');
}
function clubDescriptor(club: SavedVersion['participationBasis'][number]['club']) {
  return { id: club.id, name: club.name, abbreviation: club.abbreviation };
}
function stadiumDescriptor(stadium: SavedVersion['participationBasis'][number]['homeStadium']) {
  return { id: stadium.id, code: stadium.code, name: stadium.name };
}

/** Initial Draft orchestration owns persistence; pure generation/validation carry sporting rules. */
export class SchedulesService {
  constructor(
    private readonly execution: HttpBusinessExecutionAdapter,
    private readonly activation: RegulationActivationService,
    private readonly audit: AuditWriterService,
    private readonly businessHistory: BusinessHistoryService,
    private readonly receipts = new CommandReceiptService(),
  ) {}

  async approve(request: Request, versionId: string, input: ApproveScheduleDto) {
    if (uuid(input.submittedVersionId) !== versionId) throw invalid();
    const acknowledged = input.acknowledgedOutsideSeasonItemIds.map(uuid).sort();
    const decisionEvidenceDigest = this.receipts.schedulingEvidenceDigest({
      acknowledgedOutsideSeasonItemIds: acknowledged,
    });
    return this.guarded(async () => {
      const result = await this.execution.executeCritical(
        request,
        this.decisionOperation(versionId),
        {
          action: 'SCHEDULE_INITIAL_APPROVED',
          targetId: versionId,
          payload: {
            expectedRevision: input.expectedRevision,
            submittedVersionId: versionId,
            reviewedContentDigest: input.reviewedContentDigest,
            reviewedBasisDigest: input.reviewedBasisDigest,
            decisionEvidenceDigest,
          },
        },
        async (context, command) => {
          const v = await context.db.scheduleVersion.findUniqueOrThrow({
            where: { id: versionId },
            include: versionRelations,
          });
          assertRevision(v.revision, input.expectedRevision);
          if (
            v.state !== 'PENDING' ||
            v.scheduleCase.currentDraftVersionId !== versionId ||
            v.scheduleCase.currentApprovedVersionId
          )
            throw conflict();
          await resolveEffectiveRegulationWithInstant(context, v.seasonId, this.activation);
          const validation = await this.validation(context, v, command.accountId);
          if (
            contentDigest(v) !== input.reviewedContentDigest ||
            validation.currentBasisDigest !== input.reviewedBasisDigest ||
            !validation.isValid
          )
            throw conflict(
              'BASIS_CHANGED',
              'Nội dung hoặc cơ sở lịch đã thay đổi; cần xem xét lại.',
            );
          const outside = validation.fixtures
            .filter((f) => f.findings.some((x) => x.code === 'OUTSIDE_SEASON'))
            .map((f) => f.id)
            .sort();
          if (JSON.stringify(outside) !== JSON.stringify(acknowledged))
            throw conflict('BASIS_CHANGED', 'Cần xác nhận các trận ngoài khoảng ngày mùa giải.');
          const now = await this.commitmentInstant(context, v);
          const rounds = [...new Set(v.draftItems.map((i) => i.roundNumber))].map((number) => ({
            id: randomUUID(),
            seasonId: v.seasonId,
            number,
          }));
          await context.db.round.createMany({ data: rounds });
          const matches = v.draftItems.map((i) => ({
            id: randomUUID(),
            seasonId: v.seasonId,
            roundId: rounds.find((r) => r.number === i.roundNumber)!.id,
            homeClubId: i.homeClubId,
            awayClubId: i.awayClubId,
            approvedDraftItemId: i.id,
            initialVersionId: v.id,
            updatedAt: now,
          }));
          await context.db.match.createMany({ data: matches });
          const revisions = matches.map((m) => {
            const item = v.draftItems.find((i) => i.id === m.approvedDraftItemId)!;
            return {
              id: randomUUID(),
              seasonId: v.seasonId,
              matchId: m.id,
              number: 1,
              scheduledAt: item.scheduledAt!,
              stadiumId: item.stadiumId!,
              allocationState: 'ALLOCATED',
              initialVersionId: v.id,
              officialSnapshot: {
                schemaVersion: 1,
                source: { initialVersionId: v.id, approvedDraftItemId: item.id },
                homeClub: clubDescriptor(
                  v.participationBasis.find((b) => b.clubId === item.homeClubId)!.club,
                ),
                awayClub: clubDescriptor(
                  v.participationBasis.find((b) => b.clubId === item.awayClubId)!.club,
                ),
                stadium: stadiumDescriptor(item.stadium!),
              },
            };
          });
          await context.db.matchScheduleRevision.createMany({ data: revisions });
          for (const revision of revisions)
            await context.db.match.update({
              where: { id: revision.matchId },
              data: { currentScheduleRevisionId: revision.id },
            });
          const saved = await context.db.scheduleVersion.update({
            where: { id: versionId },
            data: {
              state: 'APPROVED',
              revision: { increment: 1 },
              decidedAt: now,
              decidedBy: command.accountId,
              officialSnapshot: {
                schemaVersion: 1,
                source: { scheduleVersionId: v.id, regulationVersionId: v.regulationVersionId! },
                participationBasis: v.participationBasis.map((b) => ({
                  club: clubDescriptor(b.club),
                  clubApplicationId: b.clubApplicationId,
                  approvedApplicationVersionId: b.approvedApplicationVersionId,
                  homeStadiumId: b.homeStadiumId,
                })),
                stadiums: [
                  ...new Map(
                    [
                      ...v.participationBasis.map((b) => b.homeStadium),
                      ...v.draftItems.map((i) => i.stadium!),
                    ].map((stadium) => [stadium.id, stadiumDescriptor(stadium)]),
                  ).values(),
                ],
              },
            },
          });
          await context.db.scheduleCase.update({
            where: { id: v.caseId },
            data: {
              currentDraftVersionId: null,
              currentApprovedVersionId: v.id,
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
                action: 'SCHEDULE_OUTSIDE_SEASON_ACKNOWLEDGED',
                objectKind: 'ScheduleVersion',
                objectId: v.id,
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
            action: 'SCHEDULE_INITIAL_APPROVED',
            objectKind: 'ScheduleVersion',
            objectId: v.id,
            seasonId: v.seasonId,
            outcome: 'SUCCESS',
            before: { versionId: v.id, state: v.state, revision: v.revision.toString() },
            after: {
              versionId: v.id,
              state: saved.state,
              revision: saved.revision.toString(),
              totalFixtures: matches.length,
              reviewedContentDigest: input.reviewedContentDigest,
              reviewedBasisDigest: input.reviewedBasisDigest,
              decisionEvidenceDigest,
            },
          });
          return { status: 200, data: { id: v.id, revision: saved.revision.toString() } };
        },
        async (_context, outcome) => outcome,
      );
      return result.data;
    });
  }

  async published(request: Request, seasonId: string, query: Record<string, unknown>) {
    const page = schedulePage(query, [], ['roundNumber:asc']);
    return this.guarded(() =>
      this.execution.read(request, this.operation(seasonId, false), async (context) => {
        const rows = await context.db.match.findMany({
          where: { seasonId },
          include: { round: true, currentScheduleRevision: true },
          orderBy: [
            { round: { number: 'asc' } },
            { approvedDraftItem: { homeBasis: { club: { code: 'asc' } } } },
            { id: 'asc' },
          ],
          skip: page.skip,
          take: page.take,
        });
        return withPaginationMeta(
          rows.map((m) => {
            const r = m.currentScheduleRevision;
            if (!r) throw conflict('BASIS_CHANGED');
            const descriptors = readOfficialSnapshotDescriptors(r.officialSnapshot);
            return {
              id: m.id,
              revision: m.revision.toString(),
              roundNumber: m.round.number,
              state: m.state,
              homeClub: descriptors.homeClub,
              awayClub: descriptors.awayClub,
              stadium: descriptors.stadium,
              scheduledAt: r.scheduledAt?.toISOString() ?? null,
              scheduleRevisionId: r.id,
              scheduleRevisionNumber: r.number,
              allocationState: r.allocationState,
            };
          }),
          {
            page: page.page,
            pageSize: page.pageSize,
            total: await context.db.match.count({ where: { seasonId } }),
          },
        );
      }),
    );
  }

  private decisionOperation(versionId: string, withdraw = false): HttpBusinessOperation {
    const operation = this.versionOperation(versionId, true);
    return {
      ...operation,
      authorize: async (context, actor) => {
        const v = await context.db.scheduleVersion.findUnique({
          where: { id: versionId },
          include: { editors: true },
        });
        if (!v) throw missing();
        if (withdraw) {
          await requireOfficer(context, actor, v.seasonId);
          if (v.preparedBy !== actor) throw denied();
        } else if (!(await isIndependentInitialApprover(context.db, actor, v))) throw denied();
      },
    };
  }

  async decide(
    request: Request,
    versionId: string,
    state: 'WITHDRAWN' | 'RETURNED' | 'REJECTED',
    input: ScheduleDecisionDto | ScheduleReturnDto,
  ) {
    if (uuid(input.submittedVersionId) !== versionId) throw invalid();
    const reason =
      state === 'WITHDRAWN'
        ? undefined
        : businessText((input as ScheduleReturnDto).reason, 'reason');
    return this.guarded(() =>
      this.execution.execute(
        request,
        this.decisionOperation(versionId, state === 'WITHDRAWN'),
        async (context, actor) => {
          const v = await context.db.scheduleVersion.findUniqueOrThrow({
            where: { id: versionId },
            include: versionRelations,
          });
          assertRevision(v.revision, input.expectedRevision);
          if (
            v.state !== 'PENDING' ||
            v.scheduleCase.currentDraftVersionId !== v.id ||
            v.scheduleCase.currentApprovedVersionId
          )
            throw conflict();
          await resolveEffectiveRegulationWithInstant(context, v.seasonId, this.activation);
          const now = await context.recheckAuthority();
          const saved = await context.db.scheduleVersion.update({
            where: { id: versionId },
            data: {
              state,
              revision: { increment: 1 },
              ...(state === 'WITHDRAWN'
                ? {}
                : { decidedAt: now, decidedBy: actor, decisionReason: reason }),
            },
          });
          await context.db.scheduleCase.update({
            where: { id: v.caseId },
            data: { currentDraftVersionId: null, revision: { increment: 1 }, updatedAt: now },
          });
          await this.audit.append(context, {
            actor: { kind: 'ACCOUNT', accountId: actor },
            action: `SCHEDULE_${state}`,
            objectKind: 'ScheduleVersion',
            objectId: versionId,
            seasonId: v.seasonId,
            outcome: 'SUCCESS',
            reason,
            before: { versionId, state: v.state, revision: v.revision.toString() },
            after: { versionId, state, revision: saved.revision.toString() },
          });
          return { id: versionId, revision: saved.revision.toString() };
        },
      ),
    );
  }

  async seasons(request: Request, query: Record<string, unknown>) {
    const page = schedulePage(query, [], ['code:asc']);
    return this.execution.read(
      request,
      {
        locks: [{ kind: 'seasonCollection', key: 'SeasonCollection', mode: 'shared' }],
        authorize: async (context, actor) => {
          if (!(await hasSeasonRole(context.db, actor, ['SCHEDULING_OFFICER', 'SEASON_MANAGER'])))
            throw denied();
        },
      },
      async (context, actor) => {
        const where = {
          roles: {
            some: {
              accountId: actor,
              roleCode: { in: ['SCHEDULING_OFFICER', 'SEASON_MANAGER'] },
              revokedAt: null,
            },
          },
        };
        const seasons = await context.db.season.findMany({
          where,
          select: {
            id: true,
            code: true,
            name: true,
            state: true,
            currentRegulationVersionId: true,
            scheduleCase: { select: { currentApprovedVersionId: true } },
          },
          orderBy: [{ code: 'asc' }, { id: 'asc' }],
          skip: page.skip,
          take: page.take,
        });
        const rows = [];
        for (const s of seasons)
          rows.push({
            id: s.id,
            code: s.code,
            name: s.name,
            state: s.state,
            capabilities: {
              canPrepareChanges:
                s.state === 'OPEN' &&
                !!s.currentRegulationVersionId &&
                !!s.scheduleCase?.currentApprovedVersionId &&
                (await hasSeasonRole(context.db, actor, ['SCHEDULING_OFFICER'], s.id)),
              canPrepare:
                s.state === 'OPEN' &&
                !!s.currentRegulationVersionId &&
                !s.scheduleCase?.currentApprovedVersionId &&
                (await hasSeasonRole(context.db, actor, ['SCHEDULING_OFFICER'], s.id)),
              canReviewInitial: await hasSeasonRole(context.db, actor, ['SEASON_MANAGER'], s.id),
            },
          });
        return withPaginationMeta(rows, {
          page: page.page,
          pageSize: page.pageSize,
          total: await context.db.season.count({ where }),
        });
      },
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

  /** Safe BM1 selection facts for scheduling; private registration content stays with its owner. */
  async references(request: Request, seasonId: string, query: Record<string, unknown>) {
    const page = schedulePage(query, [], ['code:asc']);
    return this.guarded(() =>
      this.execution.read(request, this.operation(seasonId, false), async (context) => {
        const where: Prisma.ClubApplicationWhereInput = {
          seasonId,
          club: { discontinuedAt: null },
          currentAcceptedVersion: { state: 'APPROVED', homeStadium: { discontinuedAt: null } },
        };
        const applications = await context.db.clubApplication.findMany({
          where,
          select: {
            club: { select: { id: true, code: true, name: true } },
            currentAcceptedVersion: {
              select: { homeStadium: { select: { id: true, code: true, name: true } } },
            },
          },
          orderBy: [{ club: { code: 'asc' } }, { id: 'asc' }],
          skip: page.skip,
          take: page.take,
        });
        return withPaginationMeta(
          applications.map((a) => ({
            ...a.club,
            homeStadium: a.currentAcceptedVersion!.homeStadium,
          })),
          {
            page: page.page,
            pageSize: page.pageSize,
            total: await context.db.clubApplication.count({ where }),
          },
        );
      }),
    );
  }

  private async sources(db: Prisma.TransactionClient, seasonId: string, clubIds: string[]) {
    return db.clubApplication.findMany({
      where: { seasonId, clubId: { in: clubIds } },
      include: { club: true, currentAcceptedVersion: { include: { homeStadium: true } } },
      orderBy: { clubId: 'asc' },
    });
  }

  private operation(
    seasonId: string,
    write: boolean,
    clubIds: string[] = [],
    versionId?: string,
  ): HttpBusinessOperation {
    const mode = write ? ('exclusive' as const) : ('shared' as const);
    return {
      locks: [{ kind: 'season', key: seasonId, mode }],
      authorize: (c, a) => (write ? requireOfficer(c, a, seasonId) : requireReader(c, a, seasonId)),
      discover: async (db) => {
        const locks: LockResource[] = write
          ? await discoverSeasonWithDueRules(db, seasonId, this.activation)
          : [];
        const schedule = await db.scheduleCase.findUnique({
          where: { seasonId },
          select: { id: true, versions: { select: { id: true } } },
        });
        if (schedule)
          locks.push(
            { kind: 'scheduleCase', key: schedule.id, mode },
            ...schedule.versions.map((v) => ({
              kind: 'scheduleVersion' as const,
              key: v.id,
              mode,
            })),
          );
        const saved = versionId
          ? await db.scheduleVersion.findUnique({
              where: { id: versionId },
              select: {
                participationBasis: { select: { clubId: true } },
                draftItems: { select: { stadiumId: true } },
              },
            })
          : null;
        const selected = [
          ...new Set([...clubIds, ...(saved?.participationBasis.map((b) => b.clubId) ?? [])]),
        ];
        for (const clubId of selected) locks.push({ kind: 'club', key: clubId, mode });
        for (const app of await this.sources(db, seasonId, selected)) {
          locks.push({ kind: 'clubApplication', key: app.id, mode });
          if (app.currentAcceptedVersionId)
            locks.push({ kind: 'clubApplicationVersion', key: app.currentAcceptedVersionId, mode });
          if (app.currentAcceptedVersion?.homeStadiumId)
            locks.push({ kind: 'stadium', key: app.currentAcceptedVersion.homeStadiumId, mode });
        }
        for (const item of saved?.draftItems ?? [])
          if (item.stadiumId) locks.push({ kind: 'stadium', key: item.stadiumId, mode });
        return locks;
      },
    };
  }

  private versionOperation(
    versionId: string,
    write: boolean,
    stadiumIds: string[] = [],
    clubIds: string[] = [],
  ): HttpBusinessOperation {
    return {
      locks: [
        { kind: 'scheduleVersion', key: versionId, mode: write ? 'exclusive' : 'shared' },
        ...stadiumIds.map((key) => ({ kind: 'stadium' as const, key, mode: 'exclusive' as const })),
      ],
      discover: async (db) => {
        const v = await db.scheduleVersion.findUnique({
          where: { id: versionId },
          select: { seasonId: true },
        });
        if (!v) return [];
        const op = this.operation(v.seasonId, write, clubIds, versionId);
        return [...op.locks, ...(await op.discover!(db))];
      },
      authorize: async (c, a) => {
        const v = await c.db.scheduleVersion.findUnique({
          where: { id: versionId },
          select: { seasonId: true },
        });
        if (!v) throw missing();
        await (write ? requireOfficer : requireReader)(c, a, v.seasonId);
      },
    };
  }

  async patch(request: Request, versionId: string, input: PatchScheduleDto) {
    const edits = input.items.map((i) => ({
      itemId: uuid(i.itemId),
      ...(i.scheduledAt !== undefined
        ? { scheduledAt: i.scheduledAt === null ? null : parseScheduleInstant(i.scheduledAt) }
        : {}),
      ...(i.stadiumId !== undefined
        ? { stadiumId: i.stadiumId === null ? null : uuid(i.stadiumId) }
        : {}),
    }));
    if (
      new Set(edits.map((i) => i.itemId)).size !== edits.length ||
      edits.some((i) => i.scheduledAt === undefined && i.stadiumId === undefined)
    )
      throw invalid();
    return this.guarded(() =>
      this.execution.execute(
        request,
        this.versionOperation(
          versionId,
          true,
          edits.flatMap((i) => (i.stadiumId ? [i.stadiumId] : [])),
        ),
        async (context, actor) => {
          const v = await context.db.scheduleVersion.findUniqueOrThrow({
            where: { id: versionId },
            include: versionRelations,
          });
          assertRevision(v.revision, input.expectedRevision);
          if (
            v.state !== 'DRAFT' ||
            v.scheduleCase.currentDraftVersionId !== v.id ||
            v.scheduleCase.currentApprovedVersionId
          )
            throw conflict();
          await resolveEffectiveRegulationWithInstant(context, v.seasonId, this.activation);
          if (edits.some((i) => !v.draftItems.some((saved) => saved.id === i.itemId)))
            throw invalid();
          for (const edit of edits)
            if (edit.stadiumId) await assertAvailableForNewUse(context, 'stadium', edit.stadiumId);
          await context.recheckAuthority();
          for (const { itemId, ...data } of edits) {
            const before = v.draftItems.find((i) => i.id === itemId)!;
            const after = await context.db.scheduleDraftItem.update({
              where: { id: itemId },
              data,
            });
            const fields = (i: typeof before) => ({
              versionId,
              itemId,
              scheduledAt: i.scheduledAt?.toISOString() ?? null,
              stadiumId: i.stadiumId,
            });
            await this.audit.append(context, {
              actor: { kind: 'ACCOUNT', accountId: actor },
              action: 'SCHEDULE_DRAFT_ITEM_UPDATED',
              objectKind: 'ScheduleVersion',
              objectId: versionId,
              seasonId: v.seasonId,
              outcome: 'SUCCESS',
              before: fields(before),
              after: fields({ ...before, ...after }),
            });
          }
          await context.db.scheduleVersionEditor.createMany({
            data: [{ versionId, accountId: actor, firstEditedAt: await context.now() }],
            skipDuplicates: true,
          });
          const saved = await context.db.scheduleVersion.update({
            where: { id: versionId },
            data: { revision: { increment: 1 } },
          });
          await context.db.scheduleCase.update({
            where: { id: v.caseId },
            data: { revision: { increment: 1 }, updatedAt: await context.now() },
          });
          return { id: versionId, revision: saved.revision.toString() };
        },
      ),
    );
  }

  private async validation(context: TransactionContext, v: SavedVersion, actor: string) {
    await this.activation.requireResolvedBasis(context, v.seasonId);
    const season = await context.db.season.findUniqueOrThrow({
      where: { id: v.seasonId },
      include: { currentRegulationVersion: true },
    });
    const rule = season.currentRegulationVersion;
    if (!rule) throw conflict('BASIS_CHANGED', 'Chưa có quy định đang có hiệu lực.');
    const matches = await context.db.match.findMany({
      where: {
        initialVersionId: { not: v.id },
        currentScheduleRevision: { allocationState: 'ALLOCATED' },
        OR: [
          { homeClubId: { in: v.participationBasis.map((b) => b.clubId) } },
          { awayClubId: { in: v.participationBasis.map((b) => b.clubId) } },
          {
            currentScheduleRevision: {
              stadiumId: { in: v.draftItems.flatMap((i) => (i.stadiumId ? [i.stadiumId] : [])) },
            },
          },
        ],
      },
      include: {
        round: true,
        currentScheduleRevision: true,
        approvedDraftItem: { include: { version: { include: { regulationVersion: true } } } },
      },
    });
    const approved: ApprovedAllocation[] = [];
    for (const m of matches) {
      const revision = m.currentScheduleRevision!;
      if (
        !m.approvedDraftItem.version.regulationVersion ||
        !revision.scheduledAt ||
        !revision.stadiumId
      )
        throw conflict('BASIS_CHANGED');
      approved.push({
        id: m.id,
        matchId: m.id,
        roundNumber: m.round.number,
        homeClubId: m.homeClubId,
        awayClubId: m.awayClubId,
        scheduledAt: revision.scheduledAt.toISOString(),
        stadiumId: revision.stadiumId,
        planning: planning(m.approvedDraftItem.version.regulationVersion),
        label: approvedFixtureLabel(revision.officialSnapshot, m.round.number),
        readable: await hasSeasonRole(
          context.db,
          actor,
          ['SCHEDULING_OFFICER', 'SEASON_MANAGER'],
          m.seasonId,
        ),
      });
    }
    const result = validateSchedule({
      items: v.draftItems.map((i) => allocation(v, i)),
      planning: planning(rule),
      now: await context.now(),
      seasonStart: season.startDate.toISOString().slice(0, 10),
      seasonEnd: season.endDate.toISOString().slice(0, 10),
      approved,
      structure: { clubs: v.participationBasis.map((b) => b.club) },
    });
    const current = await this.sources(
      context.db,
      v.seasonId,
      v.participationBasis.map((b) => b.clubId),
    );
    if (
      rule.id !== v.regulationVersionId ||
      v.participationBasis.some(
        (b) =>
          !current.some(
            (a) =>
              a.clubId === b.clubId &&
              a.currentAcceptedVersionId === b.approvedApplicationVersionId &&
              a.currentAcceptedVersion?.homeStadiumId === b.homeStadiumId &&
              !a.club.discontinuedAt &&
              !a.currentAcceptedVersion.homeStadium?.discontinuedAt,
          ),
      )
    ) {
      result.generalFindings.push({
        field: 'basis',
        code: 'BASIS_CHANGED',
        message: 'Cơ sở BM1, quy định hoặc tài nguyên đã thay đổi; cần xem xét lại.',
        severity: 'ERROR',
      });
      result.errorCount++;
      result.isValid = false;
    }
    for (const item of v.draftItems)
      if (item.stadium?.discontinuedAt) {
        result.fixtures
          .find((f) => f.id === item.id)!
          .findings.push({
            field: 'stadiumId',
            code: 'MASTER_DISCONTINUED',
            message: 'Sân đã ngừng sử dụng cho phân bổ mới.',
            severity: 'ERROR',
          });
        result.errorCount++;
        result.isValid = false;
      }
    const currentBasisDigest = createHash('sha256')
      .update(
        JSON.stringify({
          seasonRevision: season.revision.toString(),
          rule: rule.id,
          apps: current.map((a) => [
            a.id,
            a.revision.toString(),
            a.currentAcceptedVersionId,
            a.club.revision.toString(),
            a.currentAcceptedVersion?.homeStadium?.revision.toString(),
          ]),
          stadiums: v.draftItems.map((i) => [i.id, i.stadium?.revision.toString()]),
        }),
      )
      .digest('hex');
    return { versionId: v.id, revision: v.revision.toString(), currentBasisDigest, ...result };
  }

  /** Validation may itself wait; resolve the Season-owned due basis again at commitment. */
  private async commitmentInstant(context: TransactionContext, version: SavedVersion) {
    const { regulation } = await resolveEffectiveRegulationWithInstant(
      context,
      version.seasonId,
      this.activation,
    );
    if (regulation.id !== version.regulationVersionId) throw conflict('BASIS_CHANGED');
    await context.recheckAuthority();
    const now = await context.now();
    await this.activation.requireResolvedBasis(context, version.seasonId, now);
    if (version.draftItems.some((item) => !item.scheduledAt || item.scheduledAt <= now))
      throw conflict('BASIS_CHANGED');
    return now;
  }

  async submit(request: Request, versionId: string, expectedRevision: string) {
    return this.guarded(() =>
      this.execution.execute(
        request,
        this.versionOperation(versionId, true),
        async (context, actor) => {
          const v = await context.db.scheduleVersion.findUniqueOrThrow({
            where: { id: versionId },
            include: versionRelations,
          });
          assertRevision(v.revision, expectedRevision);
          if (
            v.state !== 'DRAFT' ||
            v.scheduleCase.currentDraftVersionId !== v.id ||
            v.scheduleCase.currentApprovedVersionId
          )
            throw conflict();
          await resolveEffectiveRegulationWithInstant(context, v.seasonId, this.activation);
          const validation = await this.validation(context, v, actor);
          if (!validation.isValid)
            throw conflict('BASIS_CHANGED', 'Lịch chưa hợp lệ; hãy kiểm tra toàn bộ lịch.');
          const now = await this.commitmentInstant(context, v);
          const saved = await context.db.scheduleVersion.update({
            where: { id: versionId },
            data: { state: 'PENDING', submittedAt: now, revision: { increment: 1 } },
          });
          await this.audit.append(context, {
            actor: { kind: 'ACCOUNT', accountId: actor },
            action: 'SCHEDULE_SUBMITTED',
            objectKind: 'ScheduleVersion',
            objectId: versionId,
            seasonId: v.seasonId,
            outcome: 'SUCCESS',
            before: { versionId, state: v.state, revision: v.revision.toString() },
            after: { versionId, state: saved.state, revision: saved.revision.toString() },
          });
          return { id: versionId, revision: saved.revision.toString() };
        },
      ),
    );
  }

  async validate(request: Request, versionId: string, expectedRevision: string) {
    return this.guarded(() =>
      this.execution.execute(
        request,
        this.versionOperation(versionId, false),
        async (context, actor) => {
          const v = await context.db.scheduleVersion.findUniqueOrThrow({
            where: { id: versionId },
            include: versionRelations,
          });
          assertRevision(v.revision, expectedRevision);
          return this.validation(context, v, actor);
        },
      ),
    );
  }

  async create(request: Request, seasonId: string, input: CreateScheduleDto) {
    if (
      input.predecessorVersionId &&
      (input.selectedClubIds !== undefined || !input.replacementReason)
    )
      throw invalid();
    if (
      !input.predecessorVersionId &&
      (!input.selectedClubIds || input.replacementReason !== undefined)
    )
      throw invalid();
    const clubIds = input.selectedClubIds?.map(uuid) ?? [];
    if (new Set(clubIds).size !== clubIds.length) throw invalid();
    const predecessorId = input.predecessorVersionId ? uuid(input.predecessorVersionId) : undefined;
    const reason =
      input.replacementReason === undefined
        ? undefined
        : businessText(input.replacementReason, 'reason');
    return this.guarded(() =>
      this.execution.execute(
        request,
        this.operation(seasonId, true, clubIds, predecessorId),
        async (context, actor) => {
          if (!predecessorId) return this.createDraftVersion(context, actor, seasonId, clubIds);
          const old = await context.db.scheduleVersion.findUnique({
            where: { id: predecessorId },
            include: versionRelations,
          });
          if (!old || old.seasonId !== seasonId) throw missing();
          if (!['RETURNED', 'WITHDRAWN', 'REJECTED'].includes(old.state)) throw conflict();
          return this.createDraftVersion(
            context,
            actor,
            seasonId,
            old.participationBasis.map((b) => b.clubId),
            { old, reason: reason!, copy: true },
          );
        },
      ),
    );
  }

  async regenerate(request: Request, versionId: string, input: RegenerateScheduleDto) {
    if (input.replacementConfirmed !== true) throw invalid();
    const reason = businessText(input.reason, 'reason');
    const clubIds = input.selectedClubIds.map(uuid);
    if (new Set(clubIds).size !== clubIds.length) throw invalid();
    return this.guarded(() =>
      this.execution.execute(
        request,
        this.versionOperation(versionId, true, [], clubIds),
        async (context, actor) => {
          const old = await context.db.scheduleVersion.findUniqueOrThrow({
            where: { id: versionId },
            include: versionRelations,
          });
          assertRevision(old.revision, input.expectedRevision);
          if (
            old.state !== 'DRAFT' ||
            old.scheduleCase.currentDraftVersionId !== old.id ||
            old.scheduleCase.currentApprovedVersionId
          )
            throw conflict();
          return this.createDraftVersion(context, actor, old.seasonId, clubIds, { old, reason });
        },
      ),
    );
  }

  private async createDraftVersion(
    context: TransactionContext,
    actor: string,
    seasonId: string,
    clubIds: string[],
    replacement?: { old: SavedVersion; reason: string; copy?: boolean },
  ) {
    const { regulation } = await resolveEffectiveRegulationWithInstant(
      context,
      seasonId,
      this.activation,
    );
    const existing = await context.db.scheduleCase.findUnique({
      where: { seasonId },
      include: { versions: { where: { state: { in: ['DRAFT', 'PENDING'] } } } },
    });
    if (
      existing?.currentApprovedVersionId ||
      existing?.versions.some(
        (v) => !replacement || replacement.copy || v.id !== replacement.old.id,
      )
    )
      throw conflict();
    const apps = await this.sources(context.db, seasonId, clubIds);
    if (
      apps.length !== clubIds.length ||
      apps.some(
        (a) =>
          !a.currentAcceptedVersion?.homeStadiumId || a.currentAcceptedVersion.state !== 'APPROVED',
      )
    )
      throw invalid('Cần hồ sơ BM1 đã duyệt hiện hành cho mọi câu lạc bộ.');
    for (const app of apps) {
      await assertAvailableForNewUse(context, 'club', app.clubId);
      await assertAvailableForNewUse(
        context,
        'stadium',
        app.currentAcceptedVersion!.homeStadiumId!,
      );
    }
    if (regulation.clubCount === null || regulation.formatCode === null || regulation.legs === null)
      throw invalid();
    const generated = generateFixtures({
      clubCount: regulation.clubCount,
      formatCode: regulation.formatCode,
      legs: regulation.legs,
      clubs: apps.map((a) => a.club),
    });
    if (replacement?.copy) {
      if (
        replacement.old.draftItems.length !== generated.fixtures.length ||
        replacement.old.algorithmVersion !== 'CIRCLE_V1' ||
        !Array.isArray(replacement.old.inputOrderSnapshot) ||
        !replacement.old.inputOrderSnapshot.every((id) => typeof id === 'string')
      )
        throw conflict('BASIS_CHANGED');
      generated.inputOrder = replacement.old.inputOrderSnapshot as string[];
      generated.fixtures = replacement.old.draftItems.map((i) => ({
        roundNumber: i.roundNumber,
        homeClubId: i.homeClubId,
        awayClubId: i.awayClubId,
      }));
    }
    await context.recheckAuthority();
    const schedule = existing ?? (await context.db.scheduleCase.create({ data: { seasonId } }));
    if (replacement && !replacement.copy)
      await context.db.scheduleVersion.update({
        where: { id: replacement.old.id },
        data: { state: 'REPLACED', revision: { increment: 1 } },
      });
    const latest = await context.db.scheduleVersion.aggregate({
      where: { caseId: schedule.id },
      _max: { versionNumber: true },
    });
    if (latest._max.versionNumber && !replacement) throw conflict();
    const v = await context.db.scheduleVersion.create({
      data: {
        seasonId,
        caseId: schedule.id,
        versionNumber: (latest._max.versionNumber ?? 0) + 1,
        preparedBy: actor,
        regulationVersionId: regulation.id,
        algorithmVersion: generated.algorithmVersion,
        inputOrderSnapshot: generated.inputOrder,
        predecessorVersionId: replacement?.old.id,
        replacementReason: replacement?.reason,
      },
    });
    await context.db.scheduleVersionParticipationBasis.createMany({
      data: apps.map((a) => ({
        seasonId,
        scheduleVersionId: v.id,
        clubId: a.clubId,
        clubApplicationId: a.id,
        approvedApplicationVersionId: a.currentAcceptedVersionId!,
        homeStadiumId: a.currentAcceptedVersion!.homeStadiumId!,
      })),
    });
    await context.db.scheduleDraftItem.createMany({
      data: generated.fixtures.map((f, index) => ({
        ...f,
        seasonId,
        scheduleVersionId: v.id,
        scheduledAt: replacement?.copy ? replacement.old.draftItems[index].scheduledAt : null,
        stadiumId: replacement?.copy
          ? replacement.old.draftItems[index].stadiumId
          : apps.find((a) => a.clubId === f.homeClubId)!.currentAcceptedVersion!.homeStadiumId,
      })),
    });
    if (replacement)
      await context.db.scheduleVersionEditor.createMany({
        data: [
          {
            versionId: v.id,
            accountId: replacement.old.preparedBy,
            firstEditedAt: replacement.old.createdAt,
          },
          ...replacement.old.editors.map((e) => ({
            versionId: v.id,
            accountId: e.accountId,
            firstEditedAt: e.firstEditedAt,
          })),
        ],
        skipDuplicates: true,
      });
    await context.db.scheduleCase.update({
      where: { id: schedule.id },
      data: {
        currentDraftVersionId: v.id,
        revision: { increment: 1 },
        updatedAt: await context.now(),
      },
    });
    await this.audit.append(context, {
      actor: { kind: 'ACCOUNT', accountId: actor },
      action: 'SCHEDULE_DRAFT_CREATED',
      objectKind: 'ScheduleVersion',
      objectId: v.id,
      seasonId,
      outcome: 'SUCCESS',
      after: {
        versionId: v.id,
        versionNumber: v.versionNumber,
        state: v.state,
        revision: '1',
        totalFixtures: generated.fixtures.length,
      },
    });
    if (replacement)
      await this.audit.append(context, {
        actor: { kind: 'ACCOUNT', accountId: actor },
        action: replacement.copy ? 'SCHEDULE_DRAFT_COPIED' : 'SCHEDULE_DRAFT_REPLACED',
        objectKind: 'ScheduleVersion',
        objectId: replacement.old.id,
        seasonId,
        outcome: 'SUCCESS',
        reason: replacement.reason,
        before: {
          versionId: replacement.old.id,
          state: replacement.old.state,
          revision: replacement.old.revision.toString(),
        },
        after: {
          versionId: replacement.old.id,
          state: replacement.copy ? replacement.old.state : 'REPLACED',
          revision: (replacement.old.revision + (replacement.copy ? 0n : 1n)).toString(),
          successorVersionId: v.id,
        },
      });
    return { id: v.id, revision: '1' };
  }

  async history(request: Request, versionId: string, query: Record<string, unknown>) {
    const page = schedulePage(query, [], ['occurredAt:desc']);
    return this.guarded(() =>
      this.execution.read(
        request,
        this.versionOperation(versionId, false),
        async (context, actor) => {
          const v = await context.db.scheduleVersion.findUniqueOrThrow({
            where: { id: versionId },
            select: { seasonId: true, officialSnapshot: true },
          });
          const frozen = readApprovedVersionDescriptors(v.officialSnapshot);
          const result = await this.businessHistory.listWithin(
            context,
            actor,
            {
              kind: 'ScheduleVersion',
              id: versionId,
              seasonId: v.seasonId,
              locks: [
                { kind: 'season', key: v.seasonId, mode: 'shared' },
                { kind: 'scheduleVersion', key: versionId, mode: 'shared' },
              ],
              authorize: (c, a) => requireReader(c, a, v.seasonId),
            },
            { page: page.page, pageSize: page.pageSize },
          );
          const stadiumIds = result.items
            .flatMap((event) => [event.before?.stadiumId, event.after?.stadiumId])
            .filter((id): id is string => typeof id === 'string');
          const fixtureIds = result.items
            .map((event) => event.after?.itemId ?? event.before?.itemId)
            .filter((id): id is string => typeof id === 'string');
          const fixtures = await context.db.scheduleDraftItem.findMany({
            where: { scheduleVersionId: versionId, id: { in: [...new Set(fixtureIds)] } },
            select: {
              id: true,
              roundNumber: true,
              homeClubId: true,
              awayClubId: true,
              homeBasis: { select: { club: { select: { name: true } } } },
              awayBasis: { select: { club: { select: { name: true } } } },
            },
          });
          const fixtureById = new Map(
            fixtures.map((item) => {
              const homeName =
                frozen.clubsById.get(item.homeClubId)?.name ?? item.homeBasis.club.name;
              const awayName =
                frozen.clubsById.get(item.awayClubId)?.name ?? item.awayBasis.club.name;
              return [
                item.id,
                {
                  id: item.id,
                  label: `Vòng ${item.roundNumber}: ${homeName} – ${awayName}`,
                },
              ];
            }),
          );
          const missingStadiumIds = [...new Set(stadiumIds)].filter(
            (id) => !frozen.stadiumsById.has(id),
          );
          const liveStadiums = missingStadiumIds.length
            ? await context.db.stadium.findMany({
                where: { id: { in: missingStadiumIds } },
                select: { id: true, code: true, name: true },
              })
            : [];
          const stadiumById = new Map([
            ...liveStadiums.map((stadium) => [stadium.id, stadium] as const),
            ...frozen.stadiumsById.entries(),
          ]);
          const change = (value: Record<string, unknown> | null) =>
            value && 'stadiumId' in value
              ? {
                  ...value,
                  stadium:
                    typeof value.stadiumId === 'string'
                      ? (stadiumById.get(value.stadiumId) ?? null)
                      : null,
                }
              : value;
          const items = result.items.map((event) => {
            const itemId = event.after?.itemId ?? event.before?.itemId;
            return {
              ...event,
              before: change(event.before),
              after: change(event.after),
              fixture: typeof itemId === 'string' ? (fixtureById.get(itemId) ?? null) : null,
            };
          });
          return withPaginationMeta(items, {
            page: result.page,
            pageSize: result.pageSize,
            total: result.total,
          });
        },
      ),
    );
  }

  async detail(request: Request, versionId: string) {
    return this.guarded(() =>
      this.execution.read(
        request,
        this.versionOperation(versionId, false),
        async (context, actor) => {
          const base = await context.db.scheduleVersion.findUniqueOrThrow({
            where: { id: versionId },
            include: {
              scheduleCase: true,
              editors: { orderBy: { accountId: 'asc' } },
              participationBasis: {
                include: {
                  ...versionRelations.participationBasis.include,
                  approvedApplicationVersion: { select: { officialSnapshot: true } },
                },
              },
            },
          });
          const needsValidation = base.state === 'DRAFT' || base.state === 'PENDING';
          const draftItems = needsValidation
            ? await context.db.scheduleDraftItem.findMany({
                where: { scheduleVersionId: versionId },
                orderBy: [
                  { roundNumber: 'asc' },
                  { homeBasis: { club: { code: 'asc' } } },
                  { id: 'asc' },
                ],
                include: {
                  stadium: {
                    select: {
                      id: true,
                      code: true,
                      name: true,
                      revision: true,
                      discontinuedAt: true,
                    },
                  },
                },
              })
            : await context.db.scheduleDraftItem.findMany({
                where: { scheduleVersionId: versionId },
                select: {
                  id: true,
                  roundNumber: true,
                  homeClubId: true,
                  awayClubId: true,
                  scheduledAt: true,
                  stadiumId: true,
                },
              });
          const v = { ...base, draftItems };
          const validation = needsValidation
            ? await this.validation(context, v as unknown as SavedVersion, actor)
            : null;
          const season = await context.db.season.findUniqueOrThrow({
            where: { id: v.seasonId },
            select: { state: true },
          });
          const editable =
            v.state === 'DRAFT' &&
            v.scheduleCase.currentDraftVersionId === v.id &&
            !v.scheduleCase.currentApprovedVersionId &&
            season.state === 'OPEN' &&
            (await hasSeasonRole(context.db, actor, ['SCHEDULING_OFFICER'], v.seasonId));
          const pending =
            v.state === 'PENDING' &&
            v.scheduleCase.currentDraftVersionId === v.id &&
            !v.scheduleCase.currentApprovedVersionId &&
            season.state === 'OPEN';
          const canDecide = pending && (await isIndependentInitialApprover(context.db, actor, v));
          const people = await context.db.account.findMany({
            where: {
              id: { in: [...new Set([v.preparedBy, ...v.editors.map((e) => e.accountId)])] },
            },
            select: { id: true, fullName: true, personnelCode: true },
            orderBy: { personnelCode: 'asc' },
          });
          const frozen = readApprovedVersionDescriptors(v.officialSnapshot);
          return {
            ...summary(v),
            preparedByPerson: people.find((p) => p.id === v.preparedBy) ?? null,
            contributors: people,
            reviewedContentDigest: contentDigest(v as unknown as SavedVersion),
            officialSnapshot: v.officialSnapshot,
            currentBasisDigest: validation?.currentBasisDigest ?? null,
            sourceDriftFindings:
              validation?.generalFindings.filter((f) => f.code === 'BASIS_CHANGED') ?? [],
            participationBasis: v.participationBasis.map((b) => {
              const frozenClub = frozen.clubsById.get(b.clubId);
              return {
                clubId: b.clubId,
                clubApplicationId: b.clubApplicationId,
                approvedApplicationVersionId: b.approvedApplicationVersionId,
                homeStadiumId: b.homeStadiumId,
                homeStadium:
                  v.state === 'APPROVED'
                    ? (frozen.stadiumsById.get(b.homeStadiumId) ??
                      readApplicationHomeStadium(
                        b.approvedApplicationVersion.officialSnapshot,
                        b.homeStadiumId,
                      ))
                    : b.homeStadium,
                club: {
                  id: b.club.id,
                  code: b.club.code,
                  name: frozenClub?.name ?? b.club.name,
                  abbreviation: frozenClub?.abbreviation ?? b.club.abbreviation,
                },
              };
            }),
            capabilities: {
              canEdit: editable,
              canRegenerate: editable,
              canValidate: true,
              canSubmit: editable,
              canApprove: canDecide,
              canReturn: canDecide,
              canReject: canDecide,
              canWithdraw:
                pending &&
                v.preparedBy === actor &&
                (await hasSeasonRole(context.db, actor, ['SCHEDULING_OFFICER'], v.seasonId)),
            },
          };
        },
      ),
    );
  }
  async list(request: Request, seasonId: string, query: Record<string, unknown>) {
    const page = schedulePage(query, ['state'], ['versionNumber:asc']);
    if (
      page.values.state &&
      !['DRAFT', 'PENDING', 'RETURNED', 'REJECTED', 'WITHDRAWN', 'REPLACED', 'APPROVED'].includes(
        page.values.state,
      )
    )
      throw invalid();
    return this.guarded(() =>
      this.execution.read(request, this.operation(seasonId, false), async (context) => {
        const where = { seasonId, ...(page.values.state ? { state: page.values.state } : {}) };
        const versions = await context.db.scheduleVersion.findMany({
          where,
          include: {
            scheduleCase: true,
            editors: { orderBy: { accountId: 'asc' } },
            _count: { select: { draftItems: true } },
          },
          orderBy: [{ versionNumber: 'asc' }, { id: 'asc' }],
          skip: page.skip,
          take: page.take,
        });
        return withPaginationMeta(versions.map(summary), {
          page: page.page,
          pageSize: page.pageSize,
          total: await context.db.scheduleVersion.count({ where }),
        });
      }),
    );
  }
  async items(request: Request, versionId: string, query: Record<string, unknown>) {
    const page = schedulePage(query, ['round', 'clubId', 'validationState'], ['roundNumber:asc']);
    if (
      page.values.validationState &&
      !['ERROR', 'WARNING', 'VALID'].includes(page.values.validationState)
    )
      throw invalid();
    const round = page.values.round ? Number(page.values.round) : undefined;
    if (round !== undefined && (!Number.isInteger(round) || round < 1 || round > 38))
      throw invalid();
    const clubId = page.values.clubId ? uuid(page.values.clubId) : undefined;
    return this.guarded(() =>
      this.execution.read(
        request,
        this.versionOperation(versionId, false),
        async (context, actor) => {
          if (!page.values.validationState) {
            const v = await context.db.scheduleVersion.findUniqueOrThrow({
              where: { id: versionId },
              select: {
                id: true,
                state: true,
                officialSnapshot: true,
                participationBasis: { include: versionRelations.participationBasis.include },
              },
            });
            const where = {
              scheduleVersionId: versionId,
              ...(round ? { roundNumber: round } : {}),
              ...(clubId ? { OR: [{ homeClubId: clubId }, { awayClubId: clubId }] } : {}),
            };
            const [total, rows] = await Promise.all([
              context.db.scheduleDraftItem.count({ where }),
              context.db.scheduleDraftItem.findMany({
                where,
                include: {
                  stadium: {
                    select: {
                      id: true,
                      code: true,
                      name: true,
                      revision: true,
                      discontinuedAt: true,
                    },
                  },
                },
                orderBy: [
                  { roundNumber: 'asc' },
                  { homeBasis: { club: { code: 'asc' } } },
                  { id: 'asc' },
                ],
                skip: page.skip,
                take: page.take,
              }),
            ]);
            const frozen = readApprovedVersionDescriptors(v.officialSnapshot);
            return withPaginationMeta(
              rows.map((i) => allocation(v as SavedVersion, i, frozen)),
              { page: page.page, pageSize: page.pageSize, total },
            );
          }
          const v = await context.db.scheduleVersion.findUniqueOrThrow({
            where: { id: versionId },
            include: versionRelations,
          });
          const validation = await this.validation(context, v, actor);
          const selectedIds = new Set(
            validation.fixtures
              .filter((f) =>
                page.values.validationState === 'VALID'
                  ? !validation.generalFindings.length && !f.findings.length
                  : f.findings.some((x) => x.severity === page.values.validationState) ||
                    (page.values.validationState === 'ERROR' &&
                      validation.generalFindings.some((x) => x.severity === 'ERROR')),
              )
              .map((f) => f.id),
          );
          const items = v.draftItems.filter(
            (i) =>
              selectedIds.has(i.id) &&
              (!round || i.roundNumber === round) &&
              (!clubId || i.homeClubId === clubId || i.awayClubId === clubId),
          );
          const frozen = readApprovedVersionDescriptors(v.officialSnapshot);
          return withPaginationMeta(
            items.slice(page.skip, page.skip + page.take).map((i) => allocation(v, i, frozen)),
            { page: page.page, pageSize: page.pageSize, total: items.length },
          );
        },
      ),
    );
  }
}
