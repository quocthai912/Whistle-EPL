import type { Prisma } from '../generated/prisma/client';
import type { LockResource } from '../platform/transaction-context';
import type {
  DependencyModuleRegistration,
  DependencyProvider,
  DependencyRequestMap,
} from '../season-regulations/season-dependencies.port';

async function freezeSource(db: Prisma.TransactionClient, seasonId: string) {
  return db.scheduleCase.findUnique({
    where: { seasonId },
    select: {
      id: true,
      revision: true,
      currentApprovedVersionId: true,
      currentApprovedVersion: {
        select: {
          id: true,
          revision: true,
          state: true,
          decidedAt: true,
          regulationVersionId: true,
          regulationVersion: {
            select: {
              id: true,
              seasonId: true,
              revision: true,
              clubCount: true,
              formatCode: true,
              legs: true,
              plannedMinutes: true,
              preparationMinutes: true,
              releaseMinutes: true,
            },
          },
        },
      },
    },
  });
}

/** Reads the explicit initial approval pointer, never the latest draft or current seasonal rules. */
export const schedulingFreezeProvider: DependencyProvider<'scheduleFreeze'> = {
  async discoverLocks(db, request) {
    const source = await freezeSource(db, request.seasonId);
    const locks: LockResource[] = [{ kind: 'season', key: request.seasonId, mode: 'shared' }];
    if (source) {
      locks.push({ kind: 'scheduleCase', key: source.id, mode: 'shared' });
      if (source.currentApprovedVersionId)
        locks.push({
          kind: 'scheduleVersion',
          key: source.currentApprovedVersionId,
          mode: 'shared',
        });
      if (source.currentApprovedVersion?.regulationVersionId)
        locks.push({
          kind: 'regulationVersion',
          key: source.currentApprovedVersion.regulationVersionId,
          mode: 'shared',
        });
    }
    return locks;
  },
  async read(context, request) {
    context.assertLockCoverage(await this.discoverLocks(context.db, request));
    const source = await freezeSource(context.db, request.seasonId);
    const version = source?.currentApprovedVersion;
    if (!source?.currentApprovedVersionId) {
      return {
        facts: {
          initialApprovalVersionId: null,
          frozenAt: null,
          structure: null,
          planning: null,
          affectedScheduleVersionIds: [],
        },
        basis: {
          owner: 'scheduling',
          sourceRevision: source?.revision.toString() ?? '0',
          references: [request.seasonId, ...(source ? [source.id] : [])],
        },
      };
    }
    const rule = version?.regulationVersion;
    if (
      !version ||
      version.state !== 'APPROVED' ||
      !version.decidedAt ||
      !rule ||
      rule.seasonId.toLowerCase() !== request.seasonId.toLowerCase() ||
      rule.clubCount === null ||
      rule.formatCode !== 'DOUBLE_ROUND_ROBIN' ||
      rule.legs !== 2 ||
      rule.plannedMinutes === null ||
      rule.preparationMinutes === null ||
      rule.releaseMinutes === null
    )
      throw new Error('The retained scheduling approval basis is unavailable.');
    return {
      facts: {
        initialApprovalVersionId: version.id,
        frozenAt: version.decidedAt.toISOString(),
        structure: { clubCount: rule.clubCount, formatCode: rule.formatCode, legs: rule.legs },
        planning: {
          plannedMinutes: rule.plannedMinutes,
          preparationMinutes: rule.preparationMinutes,
          releaseMinutes: rule.releaseMinutes,
        },
        affectedScheduleVersionIds: [version.id],
      },
      basis: {
        owner: 'scheduling',
        sourceRevision: `${source.id}:${source.revision}|${version.id}:${version.revision}|${rule.id}:${rule.revision}`,
        references: [request.seasonId, source.id, version.id, rule.id],
      },
    };
  },
};

async function pendingSource(db: Prisma.TransactionClient, seasonId: string) {
  const [initial, changes] = await Promise.all([
    db.scheduleVersion.findMany({
      where: { seasonId, state: 'PENDING' },
      select: { id: true, caseId: true, revision: true },
      orderBy: { id: 'asc' },
    }),
    db.scheduleChangeVersion.findMany({
      where: { seasonId, state: 'PENDING' },
      select: { id: true, caseId: true, revision: true },
      orderBy: { id: 'asc' },
    }),
  ]);
  return { initial, changes };
}

/** Scheduling's contribution only; other owners must still establish complete closing readiness. */
export const schedulingPendingWorkProvider: DependencyProvider<'schedulingPendingWork'> = {
  async discoverLocks(db, request) {
    const source = await pendingSource(db, request.seasonId);
    return [
      { kind: 'season', key: request.seasonId, mode: 'shared' },
      ...source.initial.flatMap((row) => [
        { kind: 'scheduleCase' as const, key: row.caseId, mode: 'shared' as const },
        { kind: 'scheduleVersion' as const, key: row.id, mode: 'shared' as const },
      ]),
      ...source.changes.flatMap((row) => [
        { kind: 'scheduleChangeCase' as const, key: row.caseId, mode: 'shared' as const },
        { kind: 'scheduleChangeVersion' as const, key: row.id, mode: 'shared' as const },
      ]),
    ];
  },
  async read(context, request) {
    context.assertLockCoverage(await this.discoverLocks(context.db, request));
    const source = await pendingSource(context.db, request.seasonId);
    const rows = [...source.initial, ...source.changes];
    return {
      facts: {
        pendingRequests: [
          ...source.initial.map((row) => ({ kind: 'SCHEDULE_INITIAL' as const, id: row.caseId })),
          ...source.changes.map((row) => ({ kind: 'SCHEDULE_CHANGE' as const, id: row.caseId })),
        ],
      },
      basis: {
        owner: 'scheduling',
        sourceRevision: rows.map((row) => `${row.id}:${row.revision}`).join('|') || '0',
        references: [request.seasonId, ...rows.flatMap((row) => [row.caseId, row.id])],
      },
    };
  },
};

async function masterImpactSource(
  db: Prisma.TransactionClient,
  request: DependencyRequestMap['schedulingMasterImpact'],
) {
  const club = request.resourceKind === 'CLUB';
  const pairing = { OR: [{ homeClubId: request.resourceId }, { awayClubId: request.resourceId }] };
  const [initial, changes, matches] = await Promise.all([
    db.scheduleVersion.findMany({
      where: {
        seasonId: request.seasonId,
        OR: [
          {
            participationBasis: {
              some: club ? { clubId: request.resourceId } : { homeStadiumId: request.resourceId },
            },
          },
          { draftItems: { some: club ? pairing : { stadiumId: request.resourceId } } },
        ],
      },
      select: { id: true, caseId: true, revision: true },
      orderBy: { id: 'asc' },
    }),
    db.scheduleChangeVersion.findMany({
      where: {
        seasonId: request.seasonId,
        items: {
          some: club
            ? { match: pairing }
            : {
                OR: [
                  { proposedStadiumId: request.resourceId },
                  { expectedScheduleRevision: { stadiumId: request.resourceId } },
                ],
              },
        },
      },
      select: { id: true, caseId: true, revision: true },
      orderBy: { id: 'asc' },
    }),
    db.match.findMany({
      where: {
        seasonId: request.seasonId,
        ...(club ? pairing : { scheduleRevisions: { some: { stadiumId: request.resourceId } } }),
      },
      select: { id: true, revision: true },
      orderBy: { id: 'asc' },
    }),
  ]);
  return { initial, changes, matches };
}

/** Historical and proposed references, retaining exact entity kinds for owner composition. */
export const schedulingMasterImpactProvider: DependencyProvider<'schedulingMasterImpact'> = {
  async discoverLocks(db, request) {
    const source = await masterImpactSource(db, request);
    return [
      { kind: 'season', key: request.seasonId, mode: 'shared' },
      {
        kind: request.resourceKind === 'CLUB' ? 'club' : 'stadium',
        key: request.resourceId,
        mode: 'shared',
      },
      ...source.initial.flatMap((row) => [
        { kind: 'scheduleCase' as const, key: row.caseId, mode: 'shared' as const },
        { kind: 'scheduleVersion' as const, key: row.id, mode: 'shared' as const },
      ]),
      ...source.changes.flatMap((row) => [
        { kind: 'scheduleChangeCase' as const, key: row.caseId, mode: 'shared' as const },
        { kind: 'scheduleChangeVersion' as const, key: row.id, mode: 'shared' as const },
      ]),
      ...source.matches.map((row) => ({
        kind: 'match' as const,
        key: row.id,
        mode: 'shared' as const,
      })),
    ];
  },
  async read(context, request) {
    context.assertLockCoverage(await this.discoverLocks(context.db, request));
    const source = await masterImpactSource(context.db, request);
    const affected = [
      ...source.initial.map((row) => ({ kind: 'SCHEDULE_VERSION' as const, id: row.id })),
      ...source.changes.map((row) => ({ kind: 'SCHEDULE_CHANGE_VERSION' as const, id: row.id })),
      ...source.matches.map((row) => ({ kind: 'MATCH' as const, id: row.id })),
    ];
    return {
      facts: { affected },
      basis: {
        owner: 'scheduling',
        sourceRevision:
          [...source.initial, ...source.changes, ...source.matches]
            .map((row) => `${row.id}:${row.revision}`)
            .join('|') || '0',
        references: [request.seasonId, request.resourceId, ...affected.map((row) => row.id)],
      },
    };
  },
};

export const schedulingDependencyModule: DependencyModuleRegistration = {
  writer: 'scheduling',
  providers: {
    scheduleFreeze: schedulingFreezeProvider,
    schedulingPendingWork: schedulingPendingWorkProvider,
    schedulingMasterImpact: schedulingMasterImpactProvider,
  },
};
