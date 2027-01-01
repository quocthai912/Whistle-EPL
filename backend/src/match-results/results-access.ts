import { rankingLocks } from '../statistics-reporting/ranking-sources';
import { snapshotBusinessScope, type BusinessExecutionScope } from '../platform/business-execution';
import type { RegulationActivationService } from '../season-regulations/regulation-activation.service';
import { hasSeasonRole } from '../identity-access/authority.policy';
import { denied, missing } from '../identity-access/accounts.dto';
import { discoverReportScheduleResources } from '../scheduling/schedule-reconciliation.service';
import { recordedRegistrationLocks } from '../registry-registration/registration-results-eligibility';

export function correctionScope(
  scope: BusinessExecutionScope,
  matchId: string,
  activation: RegulationActivationService,
): BusinessExecutionScope {
  scope = snapshotBusinessScope(scope);
  return {
    ...scope,
    discover: async (db) => {
      const match = await db.match.findUnique({ where: { id: matchId } });
      if (!match) return [...((await scope.discover?.(db)) ?? [])];
      const reportCase = await db.matchReportCase.findUnique({ where: { matchId: match.id } });
      const appearances = match.officialReportVersionId
        ? await db.appearance.findMany({
            where: { reportVersionId: match.officialReportVersionId },
          })
        : [];
      return [
        ...((await scope.discover?.(db)) ?? []),
        { kind: 'season', key: match.seasonId, mode: 'exclusive' },
        ...(await activation.discoverWaiting(db, match.seasonId)),
        ...appearances.map((row) => ({
          kind: 'player' as const,
          key: row.playerId,
          mode: 'shared' as const,
        })),
        { kind: 'match', key: match.id, mode: 'exclusive' },
        ...(reportCase
          ? [{ kind: 'matchReportCase' as const, key: reportCase.id, mode: 'exclusive' as const }]
          : []),
        ...(match.officialReportVersionId
          ? [
              {
                kind: 'matchReportVersion' as const,
                key: match.officialReportVersionId,
                mode: 'shared' as const,
              },
            ]
          : []),
      ];
    },
    authority: async (context, now) => {
      await scope.authority(context, now);
      const match = await context.db.match.findUnique({ where: { id: matchId } });
      if (!match || scope.principal.kind !== 'session') throw missing();
      const accountId = scope.principal.accountId;
      const manager = await hasSeasonRole(
        context.db,
        accountId,
        ['SEASON_MANAGER'],
        match.seasonId,
      );
      const officer = await hasSeasonRole(
        context.db,
        accountId,
        ['RESULTS_OFFICER'],
        match.seasonId,
      );
      if (!manager && !officer) throw missing();
      const delegated =
        officer &&
        !!(await context.db.delegationGrant.count({
          where: {
            recipientId: accountId,
            seasonId: match.seasonId,
            actionCode: 'PREPARE_OFFICIAL_RESULT_CORRECTION',
            startsAt: { lte: now },
            endsAt: { gt: now },
            revokedAt: null,
            terminatedAt: null,
          },
        }));
      if (!manager && !delegated) throw denied();
    },
  };
}

export function initialReportScope(
  scope: BusinessExecutionScope,
  matchId: string,
  activation: RegulationActivationService,
): BusinessExecutionScope {
  scope = snapshotBusinessScope(scope);
  return {
    ...scope,
    discover: async (db) => {
      const match = await db.match.findUnique({ where: { id: matchId } });
      if (!match) return [...((await scope.discover?.(db)) ?? [])];
      const reportCase = await db.matchReportCase.findUnique({ where: { matchId } });
      const versions = await db.matchReportVersion.findMany({ where: { matchId } });
      return [
        ...((await scope.discover?.(db)) ?? []),
        { kind: 'season', key: match.seasonId, mode: 'exclusive' },
        ...(await activation.discoverWaiting(db, match.seasonId)),
        { kind: 'match', key: matchId, mode: 'exclusive' },
        ...(reportCase
          ? [{ kind: 'matchReportCase' as const, key: reportCase.id, mode: 'exclusive' as const }]
          : []),
        ...versions.map((v) => ({
          kind: 'matchReportVersion' as const,
          key: v.id,
          mode: 'shared' as const,
        })),
      ];
    },
    authority: async (context, now) => {
      await scope.authority(context, now);
      const match = await context.db.match.findUnique({ where: { id: matchId } });
      if (!match || scope.principal.kind !== 'session') throw missing();
      const accountId = scope.principal.accountId;
      if (
        !(await hasSeasonRole(
          context.db,
          accountId,
          ['RESULTS_OFFICER', 'SEASON_MANAGER'],
          match.seasonId,
        ))
      )
        throw missing();
      if (!(await hasSeasonRole(context.db, accountId, ['RESULTS_OFFICER'], match.seasonId)))
        throw denied();
    },
  };
}

/** Protect target scope and current role before work or receipt lookup, without state predicates. */
export function reportScope(
  scope: BusinessExecutionScope,
  versionId: string,
  access: 'READ' | 'PREPARE' | 'DECIDE',
  activation?: RegulationActivationService,
  proposedRegistrations: readonly string[] = [],
): BusinessExecutionScope {
  scope = snapshotBusinessScope(scope);
  return {
    ...scope,
    discover: async (db) => {
      const report = await db.matchReportVersion.findUnique({ where: { id: versionId } });
      const appearances = await db.appearance.findMany({
        where: { reportVersionId: versionId },
        select: {
          playerId: true,
          clubId: true,
          registrationCaseId: true,
          registrationVersionId: true,
        },
      });
      const registryLocks = appearances.flatMap((row) =>
        recordedRegistrationLocks(row.playerId, [row]),
      );
      if (proposedRegistrations.length && report) {
        const sources = await db.registrationVersion.findMany({
          where: { seasonId: report.seasonId, id: { in: [...proposedRegistrations] } },
          include: { registration: true },
        });
        for (const source of sources)
          registryLocks.push(
            ...recordedRegistrationLocks(source.registration.playerId, [
              {
                clubId: source.registration.clubId,
                registrationCaseId: source.caseId,
                registrationVersionId: source.id,
              },
            ]),
          );
      }
      const causes =
        report && access === 'DECIDE'
          ? await db.resultEligibilityReviewCase.findMany({ where: { matchId: report.matchId } })
          : [];
      const summaries =
        report && access === 'DECIDE'
          ? await db.seasonSummaryCase.findMany({ where: { seasonId: report.seasonId } })
          : [];
      return [
        ...((await scope.discover?.(db)) ?? []),
        ...registryLocks,
        ...(report?.baseOfficialReportVersionId && access === 'DECIDE'
          ? await rankingLocks(db, report.seasonId)
          : []),
        ...causes.map((row) => ({
          kind: 'resultEligibilityReviewCase' as const,
          key: row.id,
          mode: 'exclusive' as const,
        })),
        ...summaries.flatMap((row) => [
          { kind: 'seasonSummaryCase' as const, key: row.id, mode: 'exclusive' as const },
          ...(row.currentConfirmedVersionId
            ? [
                {
                  kind: 'seasonSummaryVersion' as const,
                  key: row.currentConfirmedVersionId,
                  mode: 'shared' as const,
                },
              ]
            : []),
        ]),
        ...(await discoverReportScheduleResources(
          db,
          versionId,
          access === 'READ' ? 'shared' : 'exclusive',
        )),
        ...(report
          ? [
              {
                kind: 'season' as const,
                key: report.seasonId,
                mode: access === 'READ' ? ('shared' as const) : ('exclusive' as const),
              },
              ...(activation ? await activation.discoverWaiting(db, report.seasonId) : []),
              {
                kind: 'match' as const,
                key: report.matchId,
                mode: access === 'READ' ? ('shared' as const) : ('exclusive' as const),
              },
              {
                kind: 'matchReportCase' as const,
                key: report.caseId,
                mode: access === 'READ' ? ('shared' as const) : ('exclusive' as const),
              },
              {
                kind: 'matchReportVersion' as const,
                key: versionId,
                mode: access === 'READ' ? ('shared' as const) : ('exclusive' as const),
              },
              ...(report.baseOfficialReportVersionId
                ? [
                    {
                      kind: 'matchReportVersion' as const,
                      key: report.baseOfficialReportVersionId,
                      mode: 'shared' as const,
                    },
                  ]
                : []),
            ]
          : []),
        ...appearances.map((row) => ({
          kind: 'player' as const,
          key: row.playerId,
          mode: 'shared' as const,
        })),
      ];
    },
    authority: async (context, now) => {
      await scope.authority(context, now);
      const report = await context.db.matchReportVersion.findUnique({ where: { id: versionId } });
      if (!report || scope.principal.kind !== 'session') throw missing();
      const accountId = scope.principal.accountId;
      const officer = await hasSeasonRole(
        context.db,
        accountId,
        ['RESULTS_OFFICER'],
        report.seasonId,
      );
      const manager = await hasSeasonRole(
        context.db,
        accountId,
        ['SEASON_MANAGER'],
        report.seasonId,
      );
      if (!officer && !manager) throw missing();
      const delegated =
        officer &&
        !!(await context.db.delegationGrant.count({
          where: {
            recipientId: accountId,
            seasonId: report.seasonId,
            actionCode: 'PREPARE_OFFICIAL_RESULT_CORRECTION',
            startsAt: { lte: now },
            endsAt: { gt: now },
            revokedAt: null,
            terminatedAt: null,
          },
        }));
      if (
        access === 'READ'
          ? !(officer || manager)
          : access === 'DECIDE'
            ? !manager
            : report.baseOfficialReportVersionId
              ? !(manager || delegated)
              : !officer
      )
        throw denied();
    },
  };
}
