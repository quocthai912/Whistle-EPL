import type { Request } from 'express';
import type { TransactionContext } from '../platform/transaction-context';
import {
  HttpBusinessExecutionAdapter,
  type HttpBusinessOperation,
} from '../platform/http-business-execution';
import { hasSeasonRole } from '../identity-access/authority.policy';
import { missing, invalid, businessText } from '../identity-access/accounts.dto';
import { withPaginationMeta } from '../platform/response-envelope.interceptor';
import { assessReport } from './report-validation';
import { assessProgressionCorrection } from './progression-corrections.service';
import { canCopyReportSuccessor } from './report-content';
import { Prisma, type Match, type MatchScheduleRevision } from '../generated/prisma/client';
import { uuid } from '../identity-access/accounts.dto';
import { auditSelection, projectBusinessHistory } from '../audit/audit-view.policy';
import { resultsAuditPolicies } from '../audit/results-audit.policy';
import { recordedRegistrationLocks } from '../registry-registration/registration-results-eligibility';
import { discoverReportScheduleResources } from '../scheduling/schedule-reconciliation.service';
import { readOfficialSnapshotDescriptors } from '../scheduling/schedule-projection';
import { ApplicationError } from '../platform/application-error';

/** Internal Results reads select their fields explicitly, under live seasonal access. */
export class ReportProjection {
  constructor(private readonly execution: HttpBusinessExecutionAdapter) {}

  matches(request: Request, seasonId: string, query: Record<string, unknown>) {
    const { page, pageSize } = reportPage(query, [
      'roundNumber',
      'clubId',
      'matchState',
      'resultState',
      'search',
    ]);
    const state = enumFilter(query.matchState, [
      'NOT_STARTED',
      'POSTPONED',
      'IN_PROGRESS',
      'ENDED',
    ]);
    const resultState = enumFilter(query.resultState, ['NONE', 'UNOFFICIAL', 'OFFICIAL']);
    const roundNumber =
      query.roundNumber === undefined ? undefined : reportPage({ page: query.roundNumber }).page;
    const clubId = query.clubId === undefined ? undefined : uuid(String(query.clubId));
    const search = reportSearch(query.search);
    return this.execution.read(
      request,
      {
        locks: [{ kind: 'season', key: seasonId, mode: 'shared' }],
        authorize: (context, accountId) => requireReportReader(context, accountId, seasonId),
      },
      async (context) => {
        if (
          roundNumber &&
          !(await context.db.round.count({ where: { seasonId, number: roundNumber } }))
        )
          throw invalid();
        const conditions = [
          Prisma.sql`m.season_id=${seasonId}::uuid`,
          ...(state ? [Prisma.sql`m.state=${state}`] : []),
          ...(roundNumber ? [Prisma.sql`r.number=${roundNumber}`] : []),
          ...(clubId
            ? [Prisma.sql`(m.home_club_id=${clubId}::uuid OR m.away_club_id=${clubId}::uuid)`]
            : []),
          ...(search
            ? [
                Prisma.sql`(strpos(lower(s.official_snapshot->'homeClub'->>'name'),lower(${search}))>0 OR strpos(lower(s.official_snapshot->'awayClub'->>'name'),lower(${search}))>0 OR strpos(lower(s.official_snapshot->'stadium'->>'name'),lower(${search}))>0)`,
              ]
            : []),
          ...(resultState === 'OFFICIAL'
            ? [Prisma.sql`m.official_report_version_id IS NOT NULL`]
            : []),
          ...(resultState === 'UNOFFICIAL'
            ? [
                Prisma.sql`m.official_report_version_id IS NULL AND EXISTS(SELECT 1 FROM match_report_case c WHERE c.match_id=m.id)`,
              ]
            : []),
          ...(resultState === 'NONE'
            ? [
                Prisma.sql`m.official_report_version_id IS NULL AND NOT EXISTS(SELECT 1 FROM match_report_case c WHERE c.match_id=m.id)`,
              ]
            : []),
        ];
        const from = Prisma.sql`FROM match m JOIN round r ON r.id=m.round_id JOIN club h ON h.id=m.home_club_id JOIN club a ON a.id=m.away_club_id JOIN match_schedule_revision s ON s.id=m.current_schedule_revision_id WHERE ${Prisma.join(conditions, ' AND ')}`;
        const ids = await context.db.$queryRaw<{ id: string }[]>(
          Prisma.sql`SELECT m.id ${from} ORDER BY r.number,h.code,a.code,m.id LIMIT ${pageSize} OFFSET ${(page - 1) * pageSize}`,
        );
        const count = await context.db.$queryRaw<{ total: number }[]>(
          Prisma.sql`SELECT count(*)::int AS total ${from}`,
        );
        const fetched = await context.db.match.findMany({
          where: { id: { in: ids.map((r) => r.id) } },
          include: {
            round: true,
            currentScheduleRevision: true,
            officialReportVersion: {
              select: { id: true, enteredHomeScore: true, enteredAwayScore: true },
            },
            matchReportCases: {
              select: {
                id: true,
                matchReportVersions: { where: { state: 'PENDING' }, select: { id: true }, take: 1 },
              },
            },
          },
        });
        const rows = ids.map((r) => fetched.find((m) => m.id === r.id)!);
        return withPaginationMeta(
          rows.map((row) => ({
            id: row.id,
            revision: row.revision.toString(),
            roundNumber: row.round.number,
            state: row.state,
            actualKickoff: row.actualKickoff?.toISOString() ?? null,
            actualEnd: row.actualEnd?.toISOString() ?? null,
            ...projectReportSchedule(row.currentScheduleRevision),
            officialVersionId: row.officialReportVersionId,
            pendingVersionId: row.matchReportCases[0]?.matchReportVersions[0]?.id ?? null,
            officialScore: row.officialReportVersion
              ? {
                  home: row.officialReportVersion.enteredHomeScore,
                  away: row.officialReportVersion.enteredAwayScore,
                }
              : null,
            resultState: row.officialReportVersionId
              ? 'OFFICIAL'
              : row.matchReportCases.length
                ? 'UNOFFICIAL'
                : 'NONE',
          })),
          { page, pageSize, total: count[0].total },
        );
      },
    );
  }

  versions(request: Request, matchId: string, query: Record<string, unknown>) {
    const { page, pageSize } = reportPage(query, ['state']);
    const state = enumFilter(query.state, [
      'DRAFT',
      'PENDING',
      'CONFIRMED',
      'RETURNED',
      'WITHDRAWN',
      'REJECTED',
    ]);
    return this.execution.read(request, matchReadOperation(matchId), async (context) => {
      const where = { matchId, ...(state ? { state } : {}) };
      const rows = await context.db.matchReportVersion.findMany({
        where,
        orderBy: [{ versionNumber: 'desc' }, { id: 'asc' }],
        skip: (page - 1) * pageSize,
        take: pageSize,
        select: {
          id: true,
          caseId: true,
          versionNumber: true,
          revision: true,
          state: true,
          predecessorVersionId: true,
          baseOfficialReportVersionId: true,
          submittedAt: true,
          decidedAt: true,
        },
      });
      return withPaginationMeta(
        rows.map((row) => ({ ...row, revision: row.revision.toString() })),
        { page, pageSize, total: await context.db.matchReportVersion.count({ where }) },
      );
    });
  }

  history(request: Request, matchId: string, query: Record<string, unknown>) {
    const { page, pageSize } = reportPage(query, ['action']);
    const action = enumFilter(query.action, Object.keys(resultsAuditPolicies));
    return this.execution.read(request, matchReadOperation(matchId), async (context) => {
      const reportCase = await context.db.matchReportCase.findUnique({ where: { matchId } });
      const progressions = await context.db.matchProgressionCorrectionCase.findMany({
        where: { matchId },
        select: { id: true },
      });
      const reviews = await context.db.resultEligibilityReviewCase.findMany({
        where: { matchId },
        select: { id: true },
      });
      const match = await context.db.match.findUniqueOrThrow({ where: { id: matchId } });
      const where: Prisma.AuditRecordWhereInput = {
        seasonId: match.seasonId,
        actionCode: action ?? { in: Object.keys(resultsAuditPolicies) },
        OR: [
          { objectKind: 'Match', objectId: matchId },
          ...(reportCase ? [{ objectKind: 'MatchReportCase', objectId: reportCase.id }] : []),
          {
            objectKind: 'MatchProgressionCorrectionCase',
            objectId: { in: progressions.map((p) => p.id) },
          },
          { objectKind: 'ResultEligibilityReviewCase', objectId: { in: reviews.map((p) => p.id) } },
        ],
      };
      const rows = await context.db.auditRecord.findMany({
        where,
        select: auditSelection,
        orderBy: [{ occurredAt: 'desc' }, { id: 'asc' }],
        skip: (page - 1) * pageSize,
        take: pageSize,
      });
      const versions = await context.db.matchReportVersion.findMany({
        where: { matchId },
        select: {
          id: true,
          versionNumber: true,
          state: true,
          enteredHomeScore: true,
          enteredAwayScore: true,
        },
      });
      const scheduleRevisions = await context.db.matchScheduleRevision.findMany({
        where: { matchId },
        select: { id: true, number: true },
      });
      const byId = new Map(versions.map((version) => [version.id, version]));
      const scheduleNumberById = new Map(scheduleRevisions.map((rev) => [rev.id, rev.number]));
      const history = projectBusinessHistory(rows).map((row) => {
        const describe = (side: Record<string, unknown> | null, before: boolean) => {
          if (!side) return null;
          const scheduleExtra =
            row.actionCode === 'MATCH_SCHEDULE_RECONCILED'
              ? {
                  ...(typeof side.scheduleRevisionId === 'string' &&
                  scheduleNumberById.has(side.scheduleRevisionId)
                    ? { scheduleNumber: scheduleNumberById.get(side.scheduleRevisionId) }
                    : {}),
                  ...(typeof side.historicalScheduleRevisionId === 'string' &&
                  scheduleNumberById.has(side.historicalScheduleRevisionId)
                    ? {
                        historicalScheduleNumber: scheduleNumberById.get(
                          side.historicalScheduleRevisionId,
                        ),
                      }
                    : {}),
                  ...(typeof side.erroneousScheduleRevisionId === 'string' &&
                  scheduleNumberById.has(side.erroneousScheduleRevisionId)
                    ? {
                        erroneousScheduleNumber: scheduleNumberById.get(
                          side.erroneousScheduleRevisionId,
                        ),
                      }
                    : {}),
                  ...(typeof side.authorizingReportVersionId === 'string' &&
                  byId.has(side.authorizingReportVersionId)
                    ? {
                        authorizingVersionNumber: byId.get(side.authorizingReportVersionId)!
                          .versionNumber,
                      }
                    : {}),
                }
              : {};
          const id =
            before && row.actionCode === 'OFFICIAL_RESULT_CORRECTED'
              ? side.baseOfficialReportVersionId
              : side.reportVersionId;
          const version = typeof id === 'string' ? byId.get(id) : undefined;
          if (!version)
            return Object.keys(scheduleExtra).length ? { ...side, ...scheduleExtra } : side;
          return {
            ...side,
            ...scheduleExtra,
            versionNumber: version.versionNumber,
            ...(['OFFICIAL_RESULT_CONFIRMED', 'OFFICIAL_RESULT_CORRECTED'].includes(
              row.actionCode,
            ) && version.state === 'CONFIRMED'
              ? {
                  homeScore: version.enteredHomeScore,
                  awayScore: version.enteredAwayScore,
                  ...(before && row.actionCode === 'OFFICIAL_RESULT_CORRECTED'
                    ? { sourceState: version.state }
                    : {}),
                }
              : {}),
          };
        };
        return { ...row, before: describe(row.before, true), after: describe(row.after, false) };
      });
      return withPaginationMeta(history, {
        page,
        pageSize,
        total: await context.db.auditRecord.count({ where }),
      });
    });
  }

  detail(request: Request, versionId: string) {
    return this.readReportDetail(request, versionId, false);
  }

  correctionDetail(request: Request, requestId: string) {
    return this.readReportDetail(request, requestId, true);
  }

  private readReportDetail(request: Request, versionId: string, correctionOnly: boolean) {
    const operation: HttpBusinessOperation = {
      locks: [],
      discover: async (db) => {
        const report = await db.matchReportVersion.findUnique({ where: { id: versionId } });
        const appearances = await db.appearance.findMany({ where: { reportVersionId: versionId } });
        return report
          ? [
              ...(await matchReadOperation(report.matchId).discover!(db)),
              ...appearances.flatMap((a) => recordedRegistrationLocks(a.playerId, [a])),
              ...(await discoverReportScheduleResources(db, versionId, 'shared')),
              { kind: 'matchReportCase', key: report.caseId, mode: 'shared' },
              { kind: 'matchReportVersion', key: report.id, mode: 'shared' },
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
          : [];
      },
      authorize: async (context, accountId) => {
        const report = await context.db.matchReportVersion.findUnique({ where: { id: versionId } });
        if (!report || (correctionOnly && !report.baseOfficialReportVersionId)) throw missing();
        await requireReportReader(context, accountId, report.seasonId);
      },
    };
    return this.execution.read(request, operation, async (context, accountId) => {
      const assessed = await assessReport(context, versionId);
      const { report, match } = assessed;
      if (correctionOnly && !report.baseOfficialReportVersionId) throw missing();
      const reportCase = await context.db.matchReportCase.findUniqueOrThrow({
        where: { id: report.caseId },
      });
      const season = await context.db.season.findUniqueOrThrow({ where: { id: report.seasonId } });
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
      const editors = await context.db.matchReportVersionEditor.findMany({
        where: { versionId },
        select: { account: { select: { id: true, fullName: true, personnelCode: true } } },
        orderBy: { accountId: 'asc' },
      });
      const pendingReversal = !!(await context.db.matchProgressionCorrectionVersion.count({
        where: { matchId: match.id, state: 'PENDING' },
      }));
      const pendingVersionId =
        (
          await context.db.matchReportVersion.findFirst({
            where: { matchId: match.id, state: 'PENDING' },
            select: { id: true },
          })
        )?.id ?? null;
      const now = await context.now();
      const delegated =
        officer &&
        (await hasCorrectionPreparationDelegation(context.db, accountId, report.seasonId, now));
      const canPrepareCorrection = manager || delegated;
      const editable =
        season.state === 'OPEN' &&
        (report.baseOfficialReportVersionId ? canPrepareCorrection : officer) &&
        report.state === 'DRAFT' &&
        report.baseOfficialReportVersionId === match.officialReportVersionId &&
        reportCase.currentDraftVersionId === versionId;
      const independent =
        manager &&
        report.preparedBy !== accountId &&
        !editors.some((e) => e.account.id === accountId);
      const actions = ['VALIDATE'];
      if (editable) {
        actions.push('SAVE');
        if (!report.baseOfficialReportVersionId) {
          if (!pendingReversal && match.state === 'NOT_STARTED')
            actions.push('START', 'RECORD_COMPLETED');
          if (!pendingReversal && match.state === 'IN_PROGRESS')
            actions.push('END', 'CORRECT_TIMES');
          if (!pendingReversal && match.state === 'ENDED') actions.push('CORRECT_TIMES');
          if (!pendingReversal && !pendingVersionId && !assessed.findings.length)
            actions.push('SUBMIT');
        } else if (!pendingVersionId && !assessed.findings.length) {
          actions.push('SUBMIT');
        }
      }
      if (season.state === 'OPEN' && report.state === 'PENDING') {
        if (!report.baseOfficialReportVersionId) {
          if (officer && report.preparedBy === accountId) actions.push('WITHDRAW');
          if (independent) {
            actions.push('RETURN', 'REJECT');
            if (!pendingReversal && !match.officialReportVersionId && !assessed.findings.length)
              actions.push('CONFIRM');
          }
        } else {
          if (canPrepareCorrection && report.preparedBy === accountId) actions.push('WITHDRAW');
          if (independent) {
            actions.push('RETURN', 'REJECT');
            if (
              report.baseOfficialReportVersionId === match.officialReportVersionId &&
              !assessed.findings.length
            )
              actions.push('APPROVE');
          }
        }
      }
      if (
        report.baseOfficialReportVersionId &&
        season.state === 'OPEN' &&
        canPrepareCorrection &&
        report.state === 'DRAFT' &&
        reportCase.currentDraftVersionId === versionId &&
        match.officialReportVersionId &&
        report.baseOfficialReportVersionId !== match.officialReportVersionId
      )
        actions.push('REVIEW_BASELINE');
      if (
        report.baseOfficialReportVersionId &&
        season.state === 'OPEN' &&
        canPrepareCorrection &&
        canCopyReportSuccessor(report.state) &&
        !reportCase.currentDraftVersionId &&
        !pendingVersionId &&
        match.officialReportVersionId
      )
        actions.push('CREATE_CORRECTION_SUCCESSOR');
      const progressionReturn =
        report.state === 'RETURNED'
          ? await context.db.matchReportProgressionReturn.findUnique({
              where: { reportVersionId: versionId },
              select: { correctionVersionId: true, createdAt: true },
            })
          : null;
      const baseline = report.baseOfficialReportVersionId
        ? await projectBaseline(context, report.baseOfficialReportVersionId)
        : null;
      const staleBaseline =
        !!report.baseOfficialReportVersionId &&
        ['DRAFT', 'PENDING'].includes(report.state) &&
        report.baseOfficialReportVersionId !== match.officialReportVersionId;
      return {
        id: report.id,
        caseId: report.caseId,
        matchId: report.matchId,
        seasonId: report.seasonId,
        revision: report.revision.toString(),
        expectedCaseRevision: reportCase.revision.toString(),
        expectedMatchRevision: match.revision.toString(),
        state: report.state,
        versionNumber: report.versionNumber,
        predecessorVersionId: report.predecessorVersionId,
        baseOfficialReportVersionId: report.baseOfficialReportVersionId,
        correctionReason: report.correctionReason,
        baseline,
        progressionReturn: progressionReturn
          ? {
              correctionVersionId: progressionReturn.correctionVersionId,
              returnedAt: progressionReturn.createdAt.toISOString(),
            }
          : null,
        historicalSnapshot:
          report.state === 'CONFIRMED' ? safeHistoricalSnapshot(report.officialSnapshot) : null,
        actualKickoff: report.actualKickoff?.toISOString() ?? null,
        actualEnd: report.actualEnd?.toISOString() ?? null,
        enteredHomeScore: report.enteredHomeScore,
        enteredAwayScore: report.enteredAwayScore,
        refereeName: report.refereeName,
        originalReportReference: report.originalReportReference,
        signatureCrossChecked: !!report.signatureCheckedBy,
        signatureCheckedBy: report.signatureCheckedBy,
        signatureCheckedAt: report.signatureCheckedAt?.toISOString() ?? null,
        signatureChecker: report.signatureCheckedBy
          ? await context.db.account.findUnique({
              where: { id: report.signatureCheckedBy },
              select: { fullName: true, personnelCode: true },
            })
          : null,
        submittedAt: report.submittedAt?.toISOString() ?? null,
        decidedAt: report.decidedAt?.toISOString() ?? null,
        decisionReason: report.decisionReason,
        decidedBy: report.decidedBy,
        choices: await reportChoices(context, report),
        preparedBy: report.preparedBy,
        contributors: editors.map((e) => e.account),
        match: await projectReportMatch(context, match),
        officialVersionId: match.officialReportVersionId,
        pendingVersionId,
        contentDigest: assessed.contentDigest,
        currentBasisDigest: assessed.basisDigest,
        derivedHomeScore: assessed.derivedHomeScore,
        derivedAwayScore: assessed.derivedAwayScore,
        appearances: assessed.appearances.map((a) => ({
          id: a.id,
          playerId: a.playerId,
          clubId: a.clubId,
          registrationVersionId: a.registrationVersionId,
          shirtNumber: a.shirtNumber,
          matchPositionCode: a.matchPositionCode,
          recordedName: a.recordedName,
        })),
        goals: assessed.goals.map((g) => ({
          id: g.id,
          appearanceId: g.appearanceId,
          appearancePlayerId: assessed.appearances.find((a) => a.id === g.appearanceId)!.playerId,
          goalTypeId: g.goalTypeId,
          mainMinute: g.mainMinute,
          addedMinute: g.addedMinute,
        })),
        cards: assessed.cards.map((g) => ({
          id: g.id,
          appearanceId: g.appearanceId,
          appearancePlayerId: assessed.appearances.find((a) => a.id === g.appearanceId)!.playerId,
          cardTypeId: g.cardTypeId,
          mainMinute: g.mainMinute,
          addedMinute: g.addedMinute,
        })),
        scheduleBasis: assessed.schedule
          ? {
              reviewedScheduleRevisionId: assessed.schedule.reviewedScheduleRevisionId,
              discrepancyReason: assessed.schedule.discrepancyReason,
              historicalScheduleRevisionId: assessed.schedule.historicalScheduleRevisionId,
              reconciliationRequested: assessed.schedule.reconciliationRequested,
            }
          : null,
        reconciliationReview: assessed.scheduleAssessment.reconciliationReview,
        allowedActions: actions,
        blockedReasons: [
          ...(season.state === 'CLOSED' ? ['SEASON_CLOSED'] : []),
          ...(pendingReversal ? ['PENDING_PROGRESSION_CORRECTION'] : []),
          ...(staleBaseline ? ['BASIS_CHANGED'] : []),
        ],
      };
    });
  }

  seasons(request: Request, query: Record<string, unknown>) {
    const { page, pageSize } = reportPage(query, ['search', 'state']);
    const search = reportSearch(query.search);
    const state = enumFilter(query.state, ['OPEN', 'CLOSED']);
    return this.execution.read(
      request,
      { locks: [], authorize: async () => {} },
      async (context, accountId) => {
        const where = {
          roles: {
            some: {
              accountId,
              revokedAt: null,
              roleCode: { in: ['RESULTS_OFFICER', 'SEASON_MANAGER'] },
            },
          },
          ...(state ? { state } : {}),
          ...(search
            ? {
                OR: [
                  { code: { contains: search, mode: 'insensitive' as const } },
                  { name: { contains: search, mode: 'insensitive' as const } },
                ],
              }
            : {}),
        };
        const rows = await context.db.season.findMany({
          where,
          orderBy: [{ code: 'asc' }, { id: 'asc' }],
          skip: (page - 1) * pageSize,
          take: pageSize,
          select: {
            id: true,
            code: true,
            name: true,
            state: true,
            roles: { where: { accountId, revokedAt: null }, select: { roleCode: true } },
          },
        });
        return withPaginationMeta(
          rows.map(({ roles, ...season }) => ({
            ...season,
            capabilities: {
              canRead: true,
              canPrepare:
                season.state === 'OPEN' && roles.some((r) => r.roleCode === 'RESULTS_OFFICER'),
              canDecide:
                season.state === 'OPEN' && roles.some((r) => r.roleCode === 'SEASON_MANAGER'),
            },
          })),
          {
            page,
            pageSize,
            total: await context.db.season.count({ where }),
          },
        );
      },
    );
  }

  summary(request: Request, matchId: string) {
    return this.execution.read(request, matchReadOperation(matchId), async (context, accountId) => {
      const match = await context.db.match.findUniqueOrThrow({ where: { id: matchId } });
      const reportCase = await context.db.matchReportCase.findUnique({ where: { matchId } });
      const pending = await context.db.matchReportVersion.findFirst({
        where: { matchId, state: 'PENDING' },
        select: { id: true },
      });
      const latest =
        reportCase && !reportCase.currentDraftVersionId && !pending
          ? await context.db.matchReportVersion.findFirst({
              where: { caseId: reportCase.id },
              orderBy: { versionNumber: 'desc' },
              select: { state: true, baseOfficialReportVersionId: true },
            })
          : null;
      const season = await context.db.season.findUniqueOrThrow({ where: { id: match.seasonId } });
      const officer = await hasSeasonRole(
        context.db,
        accountId,
        ['RESULTS_OFFICER'],
        match.seasonId,
      );
      const manager = await hasSeasonRole(
        context.db,
        accountId,
        ['SEASON_MANAGER'],
        match.seasonId,
      );
      const now = await context.now();
      const delegated =
        officer &&
        (await hasCorrectionPreparationDelegation(context.db, accountId, match.seasonId, now));
      const canPrepare = season.state === 'OPEN' && officer;
      const canPrepareCorrection = season.state === 'OPEN' && (manager || delegated);
      const officialReport = match.officialReportVersionId
        ? await context.db.matchReportVersion.findUnique({
            where: { id: match.officialReportVersionId },
            select: { enteredHomeScore: true, enteredAwayScore: true },
          })
        : null;
      const progressionCase = await context.db.matchProgressionCorrectionCase.findUnique({
        where: { matchId },
      });
      const pendingProgression = progressionCase
        ? await context.db.matchProgressionCorrectionVersion.findFirst({
            where: { caseId: progressionCase.id, state: 'PENDING' },
            select: { id: true },
          })
        : null;
      const latestProgression = progressionCase
        ? await context.db.matchProgressionCorrectionVersion.findFirst({
            where: { caseId: progressionCase.id },
            orderBy: { versionNumber: 'desc' },
            select: { id: true, state: true },
          })
        : null;
      const allowedActions: string[] = [];
      if (
        canPrepare &&
        !reportCase?.currentDraftVersionId &&
        !pending &&
        !match.officialReportVersionId &&
        match.state !== 'POSTPONED' &&
        (!reportCase ||
          (latest && !latest.baseOfficialReportVersionId && canCopyReportSuccessor(latest.state)))
      )
        allowedActions.push('CREATE_REPORT');
      if (
        canPrepareCorrection &&
        match.officialReportVersionId &&
        !reportCase?.currentDraftVersionId &&
        !pending
      )
        allowedActions.push('CREATE_CORRECTION');
      if (
        canPrepare &&
        !match.officialReportVersionId &&
        ['IN_PROGRESS', 'ENDED'].includes(match.state) &&
        !progressionCase
      )
        allowedActions.push('CREATE_PROGRESSION_CORRECTION');
      return {
        match: await projectReportMatch(context, match),
        reportCase: reportCase
          ? {
              id: reportCase.id,
              revision: reportCase.revision.toString(),
              currentDraftVersionId: reportCase.currentDraftVersionId,
            }
          : null,
        progressionCorrection: progressionCase
          ? {
              caseId: progressionCase.id,
              revision: progressionCase.revision.toString(),
              currentDraftVersionId: progressionCase.currentDraftVersionId,
              pendingVersionId: pendingProgression?.id ?? null,
              latestVersionId: latestProgression?.id ?? null,
              latestState: latestProgression?.state ?? null,
            }
          : null,
        pendingVersionId: pending?.id ?? null,
        officialVersionId: match.officialReportVersionId,
        officialScore: officialReport
          ? { home: officialReport.enteredHomeScore, away: officialReport.enteredAwayScore }
          : null,
        allowedActions,
        blockedReasons: [
          ...(season.state === 'OPEN' ? [] : ['SEASON_CLOSED']),
          ...(pendingProgression ? ['PENDING_PROGRESSION_CORRECTION'] : []),
        ],
      };
    });
  }

  progressionCorrections(request: Request, matchId: string, query: Record<string, unknown>) {
    const { page, pageSize } = reportPage(query, ['state']);
    const state = enumFilter(query.state, [
      'DRAFT',
      'PENDING',
      'APPROVED',
      'RETURNED',
      'REJECTED',
      'WITHDRAWN',
    ]);
    return this.execution.read(request, matchReadOperation(matchId), async (context) => {
      const where = { matchId, ...(state ? { state } : {}) };
      const rows = await context.db.matchProgressionCorrectionVersion.findMany({
        where,
        orderBy: [{ versionNumber: 'desc' }, { id: 'asc' }],
        skip: (page - 1) * pageSize,
        take: pageSize,
        select: {
          id: true,
          caseId: true,
          matchId: true,
          versionNumber: true,
          revision: true,
          state: true,
          predecessorVersionId: true,
          beforeState: true,
          beforeKickoff: true,
          beforeEnd: true,
          proposedState: true,
          proposedKickoff: true,
          proposedEnd: true,
          correctionReason: true,
          supportingBasis: true,
          reviewedScheduleRevisionId: true,
          reviewedReportVersionId: true,
          preparedBy: true,
          submittedAt: true,
          decidedAt: true,
          decidedBy: true,
          decisionReason: true,
        },
      });
      return withPaginationMeta(
        rows.map((row) => ({
          ...row,
          revision: row.revision.toString(),
          beforeKickoff: row.beforeKickoff?.toISOString() ?? null,
          beforeEnd: row.beforeEnd?.toISOString() ?? null,
          proposedKickoff: row.proposedKickoff?.toISOString() ?? null,
          proposedEnd: row.proposedEnd?.toISOString() ?? null,
          submittedAt: row.submittedAt?.toISOString() ?? null,
          decidedAt: row.decidedAt?.toISOString() ?? null,
        })),
        {
          page,
          pageSize,
          total: await context.db.matchProgressionCorrectionVersion.count({ where }),
        },
      );
    });
  }

  progressionCorrectionDetail(request: Request, versionId: string) {
    const operation: HttpBusinessOperation = {
      locks: [],
      discover: async (db) => {
        const version = await db.matchProgressionCorrectionVersion.findUnique({
          where: { id: versionId },
        });
        if (!version) return [];
        return [
          ...(await matchReadOperation(version.matchId).discover!(db)),
          { kind: 'matchProgressionCorrectionCase', key: version.caseId, mode: 'shared' },
          { kind: 'matchProgressionCorrectionVersion', key: version.id, mode: 'shared' },
          ...(version.reviewedReportVersionId
            ? [
                {
                  kind: 'matchReportVersion' as const,
                  key: version.reviewedReportVersionId,
                  mode: 'shared' as const,
                },
              ]
            : []),
        ];
      },
      authorize: async (context, accountId) => {
        const version = await context.db.matchProgressionCorrectionVersion.findUnique({
          where: { id: versionId },
        });
        if (!version) throw missing();
        await requireReportReader(context, accountId, version.seasonId);
      },
    };
    return this.execution.read(request, operation, async (context, accountId) => {
      const assessed = await assessProgressionCorrection(context, versionId);
      const { version, match, report } = assessed;
      const proposalCase = await context.db.matchProgressionCorrectionCase.findUniqueOrThrow({
        where: { id: version.caseId },
      });
      const season = await context.db.season.findUniqueOrThrow({ where: { id: version.seasonId } });
      const officer = await hasSeasonRole(
        context.db,
        accountId,
        ['RESULTS_OFFICER'],
        version.seasonId,
      );
      const manager = await hasSeasonRole(
        context.db,
        accountId,
        ['SEASON_MANAGER'],
        version.seasonId,
      );
      const editors = await context.db.matchProgressionCorrectionVersionEditor.findMany({
        where: { versionId },
        select: { account: { select: { id: true, fullName: true, personnelCode: true } } },
        orderBy: { accountId: 'asc' },
      });
      const pendingReport = await context.db.matchReportVersion.findFirst({
        where: { matchId: match.id, state: 'PENDING', baseOfficialReportVersionId: null },
        select: {
          id: true,
          versionNumber: true,
          state: true,
          enteredHomeScore: true,
          enteredAwayScore: true,
        },
      });
      const pendingReversal = await context.db.matchProgressionCorrectionVersion.findFirst({
        where: { matchId: match.id, state: 'PENDING' },
        select: { id: true },
      });
      const latest = await context.db.matchProgressionCorrectionVersion.findFirst({
        where: { caseId: version.caseId },
        orderBy: { versionNumber: 'desc' },
        select: { id: true },
      });
      const hasConfirmed =
        !!match.officialReportVersionId ||
        !!(await context.db.matchReportVersion.count({
          where: { matchId: match.id, state: 'CONFIRMED' },
        }));
      const basisStale =
        ['DRAFT', 'PENDING'].includes(version.state) &&
        (match.revision !== version.expectedMatchRevision ||
          match.currentScheduleRevisionId !== version.reviewedScheduleRevisionId ||
          match.state !== version.beforeState ||
          match.actualKickoff?.getTime() !== version.beforeKickoff?.getTime() ||
          match.actualEnd?.getTime() !== version.beforeEnd?.getTime() ||
          (pendingReport?.id ?? null) !== version.reviewedReportVersionId);
      const independent =
        manager &&
        version.preparedBy !== accountId &&
        !editors.some((editor) => editor.account.id === accountId);
      const allowedActions: string[] = [];
      if (
        season.state === 'OPEN' &&
        officer &&
        !hasConfirmed &&
        version.state === 'DRAFT' &&
        proposalCase.currentDraftVersionId === versionId
      ) {
        allowedActions.push('SAVE');
        if (!basisStale && !pendingReversal) allowedActions.push('SUBMIT');
      }
      if (season.state === 'OPEN' && version.state === 'PENDING') {
        if (officer && version.preparedBy === accountId) allowedActions.push('WITHDRAW');
        if (independent) {
          allowedActions.push('RETURN', 'REJECT');
          if (!hasConfirmed && !basisStale) allowedActions.push('APPROVE');
        }
      }
      if (
        season.state === 'OPEN' &&
        officer &&
        !hasConfirmed &&
        ['IN_PROGRESS', 'ENDED'].includes(match.state) &&
        !proposalCase.currentDraftVersionId &&
        !pendingReversal &&
        latest?.id === versionId &&
        ['APPROVED', 'RETURNED', 'REJECTED', 'WITHDRAWN'].includes(version.state)
      )
        allowedActions.push('CREATE_SUCCESSOR');
      return {
        id: version.id,
        caseId: version.caseId,
        matchId: version.matchId,
        seasonId: version.seasonId,
        revision: version.revision.toString(),
        expectedCaseRevision: proposalCase.revision.toString(),
        expectedMatchRevision: match.revision.toString(),
        proposalExpectedMatchRevision: version.expectedMatchRevision.toString(),
        versionNumber: version.versionNumber,
        predecessorVersionId: version.predecessorVersionId,
        state: version.state,
        beforeState: version.beforeState,
        beforeKickoff: version.beforeKickoff?.toISOString() ?? null,
        beforeEnd: version.beforeEnd?.toISOString() ?? null,
        proposedState: version.proposedState,
        proposedKickoff: version.proposedKickoff?.toISOString() ?? null,
        proposedEnd: version.proposedEnd?.toISOString() ?? null,
        correctionReason: version.correctionReason,
        supportingBasis: version.supportingBasis,
        reviewedScheduleRevisionId: version.reviewedScheduleRevisionId,
        reviewedReportVersionId: version.reviewedReportVersionId,
        reviewedReport: report
          ? {
              id: report.id,
              versionNumber: report.versionNumber,
              state: report.state,
              enteredHomeScore: report.enteredHomeScore,
              enteredAwayScore: report.enteredAwayScore,
            }
          : null,
        currentPendingReport: pendingReport,
        preparedBy: version.preparedBy,
        contributors: editors.map((editor) => editor.account),
        submittedAt: version.submittedAt?.toISOString() ?? null,
        decidedAt: version.decidedAt?.toISOString() ?? null,
        decidedBy: version.decidedBy,
        decisionReason: version.decisionReason,
        match: await projectReportMatch(context, match),
        contentDigest: assessed.contentDigest,
        currentBasisDigest: assessed.basisDigest,
        allowedActions,
        blockedReasons: [
          ...(season.state === 'CLOSED' ? ['SEASON_CLOSED'] : []),
          ...(hasConfirmed ? ['OFFICIAL_RESULT_EXISTS'] : []),
          ...(basisStale ? ['BASIS_CHANGED'] : []),
        ],
      };
    });
  }
}

async function hasCorrectionPreparationDelegation(
  db: TransactionContext['db'],
  recipientId: string,
  seasonId: string,
  now: Date,
) {
  return !!(await db.delegationGrant.count({
    where: {
      recipientId,
      seasonId,
      actionCode: 'PREPARE_OFFICIAL_RESULT_CORRECTION',
      revokedAt: null,
      terminatedAt: null,
      startsAt: { lte: now },
      endsAt: { gt: now },
    },
  }));
}

/** Readable candidates only; saved-content validation remains the eligibility authority. */
async function reportChoices(
  context: TransactionContext,
  report: {
    seasonId: string;
    matchId: string;
    regulationVersionId: string | null;
    actualKickoff: Date | null;
  },
) {
  const match = await context.db.match.findUniqueOrThrow({ where: { id: report.matchId } });
  const registrations = report.actualKickoff
    ? await context.db.playerRegistration.findMany({
        where: {
          seasonId: report.seasonId,
          clubId: { in: [match.homeClubId, match.awayClubId] },
          currentValidatedVersion: {
            state: 'VALID',
            playingStart: { lte: report.actualKickoff },
            OR: [{ playingEnd: null }, { playingEnd: { gt: report.actualKickoff } }],
            AND: [
              {
                OR: [
                  { playingDisposition: null },
                  {
                    playingDisposition: {
                      notIn: ['CANCELLED_BEFORE_EFFECTIVITY', 'RECORDED_ERRONEOUS'],
                    },
                  },
                ],
              },
            ],
          },
        },
        include: {
          player: { select: { id: true, code: true, fullName: true } },
          currentValidatedVersion: { select: { id: true, shirtNumber: true } },
        },
        orderBy: [{ clubId: 'asc' }, { playerId: 'asc' }],
      })
    : [];
  const goalTypes = report.regulationVersionId
    ? await context.db.goalType.findMany({
        where: { regulationVersionId: report.regulationVersionId },
        orderBy: { code: 'asc' },
        select: { id: true, code: true, name: true, enabled: true },
      })
    : [];
  const cardTypes = report.regulationVersionId
    ? await context.db.cardType.findMany({
        where: { regulationVersionId: report.regulationVersionId },
        orderBy: { code: 'asc' },
        select: { id: true, code: true, name: true, enabled: true },
      })
    : [];
  const positions = await context.db.position.findMany({
    orderBy: { code: 'asc' },
    select: { code: true, vietnameseLabel: true },
  });
  const schedules = await context.db.matchScheduleRevision.findMany({
    where: { matchId: report.matchId },
    orderBy: { number: 'asc' },
    select: {
      id: true,
      number: true,
      scheduledAt: true,
      allocationState: true,
      createdAt: true,
      officialSnapshot: true,
    },
  });
  return {
    players: registrations.flatMap((r) =>
      r.currentValidatedVersion?.shirtNumber
        ? [
            {
              playerId: r.player.id,
              clubId: r.clubId,
              registrationVersionId: r.currentValidatedVersion.id,
              name: r.player.fullName,
              code: r.player.code,
              shirtNumber: r.currentValidatedVersion.shirtNumber,
            },
          ]
        : [],
    ),
    goalTypes,
    cardTypes,
    positions: positions.map((p) => ({ code: p.code, name: p.vietnameseLabel })),
    schedules: schedules.map((s) => ({
      id: s.id,
      number: s.number,
      scheduledAt: s.scheduledAt?.toISOString() ?? null,
      createdAt: s.createdAt.toISOString(),
      allocationState: s.allocationState,
      stadiumName: readOfficialSnapshotDescriptors(s.officialSnapshot).stadium?.name ?? null,
    })),
  };
}

async function projectReportMatch(context: TransactionContext, match: Match) {
  const schedule = match.currentScheduleRevisionId
    ? await context.db.matchScheduleRevision.findUnique({
        where: { id: match.currentScheduleRevisionId },
      })
    : null;
  const round = await context.db.round.findUniqueOrThrow({ where: { id: match.roundId } });
  const projected = projectReportSchedule(schedule);
  return {
    id: match.id,
    seasonId: match.seasonId,
    revision: match.revision.toString(),
    state: match.state,
    roundNumber: round.number,
    actualKickoff: match.actualKickoff?.toISOString() ?? null,
    actualEnd: match.actualEnd?.toISOString() ?? null,
    currentScheduleRevisionId: projected.schedule.id,
    ...projected,
  };
}

function projectReportSchedule(schedule: MatchScheduleRevision | null) {
  if (!schedule)
    throw new ApplicationError(503, 'DEPENDENCY_UNAVAILABLE', 'Chưa thể xác minh lịch trận đấu.');
  const descriptors = readOfficialSnapshotDescriptors(schedule.officialSnapshot);
  return {
    homeClub: descriptors.homeClub,
    awayClub: descriptors.awayClub,
    schedule: {
      id: schedule.id,
      scheduledAt: schedule.scheduledAt?.toISOString() ?? null,
      allocationState: schedule.allocationState,
      stadium: descriptors.stadium,
    },
  };
}

export function reportPage(query: Record<string, unknown>, filters: readonly string[] = []) {
  if (Object.keys(query).some((key) => !['page', 'pageSize', ...filters].includes(key)))
    throw invalid();
  const integer = (value: unknown, fallback: number, max: number) => {
    if (value === undefined) return fallback;
    if (
      (typeof value !== 'string' && typeof value !== 'number') ||
      !/^[1-9][0-9]*$/.test(String(value))
    )
      throw invalid();
    const n = Number(value);
    if (!Number.isSafeInteger(n) || n > max) throw invalid();
    return n;
  };
  const page = integer(query.page, 1, 100000);
  const pageSize = integer(query.pageSize, 20, 100);
  if ((page - 1) * pageSize > 1000000) throw invalid();
  return { page, pageSize };
}
function reportSearch(value: unknown) {
  if (value === undefined) return undefined;
  if (typeof value !== 'string') throw invalid();
  return businessText(value, 'name', false);
}
export function enumFilter(value: unknown, values: readonly string[]) {
  if (value === undefined) return undefined;
  if (typeof value !== 'string' || !values.includes(value)) throw invalid();
  return value;
}
export function matchReadOperation(matchId: string): HttpBusinessOperation {
  return {
    locks: [],
    discover: async (db) => {
      const match = await db.match.findUnique({ where: { id: matchId } });
      return match
        ? [
            { kind: 'season', key: match.seasonId, mode: 'shared' },
            { kind: 'match', key: match.id, mode: 'shared' },
          ]
        : [];
    },
    authorize: async (context, accountId) => {
      const match = await context.db.match.findUnique({ where: { id: matchId } });
      if (!match) throw missing();
      await requireReportReader(context, accountId, match.seasonId);
    },
  };
}
export async function requireReportReader(
  context: TransactionContext,
  accountId: string,
  seasonId: string,
) {
  if (
    !(await hasSeasonRole(context.db, accountId, ['RESULTS_OFFICER', 'SEASON_MANAGER'], seasonId))
  )
    throw missing();
}

async function projectBaseline(context: TransactionContext, baselineId: string) {
  const version = await context.db.matchReportVersion.findUnique({
    where: { id: baselineId },
    select: {
      id: true,
      versionNumber: true,
      state: true,
      actualKickoff: true,
      actualEnd: true,
      enteredHomeScore: true,
      enteredAwayScore: true,
      refereeName: true,
      originalReportReference: true,
    },
  });
  if (!version) return null;
  const [appearances, goals, cards, scheduleBasis] = await Promise.all([
    context.db.appearance.findMany({
      where: { reportVersionId: baselineId },
      select: {
        id: true,
        playerId: true,
        clubId: true,
        shirtNumber: true,
        matchPositionCode: true,
        recordedName: true,
      },
      orderBy: [{ clubId: 'asc' }, { shirtNumber: 'asc' }, { id: 'asc' }],
    }),
    context.db.goalEvent.findMany({
      where: { reportVersionId: baselineId },
      select: {
        id: true,
        appearanceId: true,
        mainMinute: true,
        addedMinute: true,
        goalType: { select: { name: true, isOwnGoal: true } },
      },
      orderBy: [{ mainMinute: 'asc' }, { addedMinute: 'asc' }, { id: 'asc' }],
    }),
    context.db.cardEvent.findMany({
      where: { reportVersionId: baselineId },
      select: {
        id: true,
        appearanceId: true,
        mainMinute: true,
        addedMinute: true,
        cardType: { select: { name: true } },
      },
      orderBy: [{ mainMinute: 'asc' }, { addedMinute: 'asc' }, { id: 'asc' }],
    }),
    context.db.matchReportScheduleBasis.findUnique({
      where: { reportVersionId: baselineId },
      select: { discrepancyReason: true },
    }),
  ]);
  const byAppearance = new Map(appearances.map((a) => [a.id, a]));
  return {
    id: version.id,
    versionNumber: version.versionNumber,
    state: version.state,
    actualKickoff: version.actualKickoff?.toISOString() ?? null,
    actualEnd: version.actualEnd?.toISOString() ?? null,
    enteredHomeScore: version.enteredHomeScore,
    enteredAwayScore: version.enteredAwayScore,
    refereeName: version.refereeName,
    originalReportReference: version.originalReportReference,
    appearancesCount: appearances.length,
    goalsCount: goals.length,
    cardsCount: cards.length,
    appearances: appearances.map((a) => ({
      playerId: a.playerId,
      clubId: a.clubId,
      shirtNumber: a.shirtNumber,
      matchPositionCode: a.matchPositionCode,
      recordedName: a.recordedName,
    })),
    goals: goals.map((g) => ({
      playerId: byAppearance.get(g.appearanceId)?.playerId ?? null,
      playerName: byAppearance.get(g.appearanceId)?.recordedName ?? '—',
      goalTypeName: g.goalType.name,
      isOwnGoal: g.goalType.isOwnGoal,
      mainMinute: g.mainMinute,
      addedMinute: g.addedMinute,
    })),
    cards: cards.map((c) => ({
      playerId: byAppearance.get(c.appearanceId)?.playerId ?? null,
      playerName: byAppearance.get(c.appearanceId)?.recordedName ?? '—',
      cardTypeName: c.cardType.name,
      mainMinute: c.mainMinute,
      addedMinute: c.addedMinute,
    })),
    discrepancyReason: scheduleBasis?.discrepancyReason ?? null,
  };
}

function safeHistoricalSnapshot(value: Prisma.JsonValue | null) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  const record = value as Prisma.JsonObject;
  if (record.schemaVersion !== 1) return null;
  return {
    schemaVersion: 1,
    teams: record.teams ?? null,
    referee: record.referee ?? null,
    appearances: record.appearances ?? [],
    goals: record.goals ?? [],
    cards: record.cards ?? [],
    schedule: record.schedule ?? null,
  };
}
