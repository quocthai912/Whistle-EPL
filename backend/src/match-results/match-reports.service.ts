import type { Prisma } from '../generated/prisma/client';
import type { BusinessExecutionScope } from '../platform/business-execution';
import type { PublicReadContext } from '../platform/public-read-execution';
import { scoringRegistrations } from '../registry-registration/registration-dependency-facts';

import { BusinessExecutionService } from '../platform/business-execution';
import {
  assertRevision,
  businessText,
  conflict,
  denied,
  invalid,
  uuid,
} from '../identity-access/accounts.dto';
import { assessReport, resultsDigest, validReportMinute } from './report-validation';
import { recordedRegistrationLocks } from '../registry-registration/registration-results-eligibility';
import { correctionScope, reportScope, initialReportScope } from './results-access';
import type { RegulationActivationService } from '../season-regulations/regulation-activation.service';
import { resolveEffectiveRegulationWithInstant } from '../season-regulations/season-write-context';
import { AuditWriterService } from '../audit/audit-writer.service';
import { canCopyReportSuccessor, copyReport } from './report-content';
import { parseUtcInstant } from '../platform/utc-instant';
import { normalizeMultilineText } from '../platform/business-text';
import { compareUtf8Bytes } from '../season-regulations/summary-snapshot-schema';

function isSnapshotObject(value: Prisma.JsonValue | undefined): value is Prisma.JsonObject {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

/** Only the official pointers already verified under the caller's season lock. */
export async function officialScoringContexts(
  context: Pick<PublicReadContext, 'db' | 'assertLockCoverage'>,
  seasonId: string,
  ids: string[],
) {
  context.assertLockCoverage([{ kind: 'season', key: seasonId, mode: 'shared' }]);
  const reports = await context.db.matchReportVersion.findMany({
    where: { seasonId, id: { in: ids }, state: 'CONFIRMED' },
    orderBy: { id: 'asc' },
    select: {
      id: true,
      matchId: true,
      officialSnapshot: true,
      appearances: {
        orderBy: { id: 'asc' },
        where: { goalEvents: { some: { goalType: { isOwnGoal: false } } } },
        select: {
          id: true,
          playerId: true,
          clubId: true,
          registrationCaseId: true,
          registrationVersionId: true,
          recordedName: true,
          _count: { select: { goalEvents: { where: { goalType: { isOwnGoal: false } } } } },
        },
      },
    },
  });
  if (reports.length !== ids.length) throw new Error('Missing official scoring sources.');
  const versions = await scoringRegistrations(
    context,
    seasonId,
    reports.flatMap((r) => r.appearances.map((a) => a.registrationVersionId)),
  );
  return reports.flatMap((report) => {
    const snapshot = report.officialSnapshot;
    if (!isSnapshotObject(snapshot) || !Array.isArray(snapshot.appearances))
      throw new Error('Missing official appearances.');
    const source = snapshot.source;
    if (
      !isSnapshotObject(source) ||
      source.reportVersionId !== report.id ||
      source.seasonId !== seasonId ||
      source.matchId !== report.matchId
    )
      throw new Error('Wrong official snapshot.');
    const appearances = snapshot.appearances;
    return report.appearances.map((a) => {
      const found = appearances.filter((row) => isSnapshotObject(row) && row.id === a.id);
      const row = found[0],
        v = versions.get(a.registrationVersionId);
      if (
        found.length !== 1 ||
        !isSnapshotObject(row) ||
        row.playerId !== a.playerId ||
        row.clubId !== a.clubId ||
        row.registrationVersionId !== a.registrationVersionId ||
        row.registrationCaseId !== a.registrationCaseId ||
        typeof row.name !== 'string' ||
        !row.name.trim() ||
        (a.recordedName !== null && row.name !== a.recordedName) ||
        !v ||
        v.caseId !== a.registrationCaseId ||
        v.clubId !== a.clubId ||
        v.playerId !== a.playerId
      )
        throw new Error('Invalid scoring appearance.');
      return {
        identity: a.playerId,
        registrationVersionId: a.registrationVersionId,
        name: row.name,
        club: v.club,
        clubCode: v.clubCode,
        u21: v.u21,
        goals: a._count.goalEvents,
      };
    });
  });
}

/** Reads distinct contributing official appearance (name, club) pairs for BM5.3 awards. */
export async function officialAwardNames(
  context: Pick<PublicReadContext, 'db' | 'assertLockCoverage'>,
  seasonId: string,
  ids: string[],
  targets: { topScorerIds: readonly string[]; goldenGloveIds: readonly string[] },
) {
  context.assertLockCoverage([{ kind: 'season', key: seasonId, mode: 'shared' }]);
  const scorerSet = new Set(targets.topScorerIds);
  const keeperSet = new Set(targets.goldenGloveIds);
  const topScorerContexts = new Map<string, Map<string, { name: string; club: string }>>();
  const goldenGloveContexts = new Map<string, Map<string, { name: string; club: string }>>();
  if (!ids.length || (!scorerSet.size && !keeperSet.size)) {
    return {
      topScorerContexts: new Map<string, { name: string; club: string }[]>(),
      goldenGloveContexts: new Map<string, { name: string; club: string }[]>(),
    };
  }
  const reports = await context.db.matchReportVersion.findMany({
    where: { seasonId, id: { in: ids }, state: 'CONFIRMED' },
    orderBy: { id: 'asc' },
    select: {
      id: true,
      matchId: true,
      enteredHomeScore: true,
      enteredAwayScore: true,
      officialSnapshot: true,
      appearances: {
        orderBy: { id: 'asc' },
        select: {
          id: true,
          playerId: true,
          clubId: true,
          matchPositionCode: true,
          registrationCaseId: true,
          registrationVersionId: true,
          recordedName: true,
          _count: { select: { goalEvents: { where: { goalType: { isOwnGoal: false } } } } },
        },
      },
    },
  });
  if (reports.length !== ids.length) throw new Error('Missing official award sources.');
  const matchRows = await context.db.match.findMany({
    where: { seasonId, id: { in: reports.map((r) => r.matchId) } },
    select: { id: true, homeClubId: true, awayClubId: true },
  });
  const matchesById = new Map(matchRows.map((m) => [m.id, m]));
  const regIds = reports.flatMap((r) =>
    r.appearances
      .filter(
        (a) =>
          (scorerSet.has(a.playerId) && a._count.goalEvents > 0) ||
          (keeperSet.has(a.playerId) && a.matchPositionCode === 'GK'),
      )
      .map((a) => a.registrationVersionId),
  );
  const versions = await scoringRegistrations(context, seasonId, regIds);
  const addContext = (
    map: Map<string, Map<string, { name: string; club: string }>>,
    playerId: string,
    name: string,
    club: string,
  ) => {
    const inner = map.get(playerId) ?? new Map<string, { name: string; club: string }>();
    inner.set(JSON.stringify([club, name]), { name, club });
    map.set(playerId, inner);
  };
  for (const report of reports) {
    const match = matchesById.get(report.matchId);
    if (!match) throw new Error('Missing match for official award source.');
    const snapshot = report.officialSnapshot;
    if (!isSnapshotObject(snapshot) || !Array.isArray(snapshot.appearances))
      throw new Error('Missing official appearances.');
    const source = snapshot.source;
    if (
      !isSnapshotObject(source) ||
      source.reportVersionId !== report.id ||
      source.seasonId !== seasonId ||
      source.matchId !== report.matchId
    )
      throw new Error('Wrong official snapshot.');
    for (const a of report.appearances) {
      const scored = scorerSet.has(a.playerId) && a._count.goalEvents > 0;
      const conceded =
        a.clubId === match.homeClubId ? report.enteredAwayScore : report.enteredHomeScore;
      const cleanSheet =
        keeperSet.has(a.playerId) && a.matchPositionCode === 'GK' && conceded === 0;
      if (!scored && !cleanSheet) continue;
      const found = snapshot.appearances.filter((row) => isSnapshotObject(row) && row.id === a.id);
      const row = found[0];
      const v = versions.get(a.registrationVersionId);
      if (
        found.length !== 1 ||
        !isSnapshotObject(row) ||
        row.playerId !== a.playerId ||
        row.clubId !== a.clubId ||
        row.registrationVersionId !== a.registrationVersionId ||
        row.registrationCaseId !== a.registrationCaseId ||
        typeof row.name !== 'string' ||
        !row.name.trim() ||
        (a.recordedName !== null && row.name !== a.recordedName) ||
        !v ||
        v.caseId !== a.registrationCaseId ||
        v.clubId !== a.clubId ||
        v.playerId !== a.playerId
      )
        throw new Error('Invalid award appearance.');
      if (scored) addContext(topScorerContexts, a.playerId, row.name, v.club);
      if (cleanSheet) addContext(goldenGloveContexts, a.playerId, row.name, v.club);
    }
  }
  const sortContexts = (map: Map<string, Map<string, { name: string; club: string }>>) =>
    new Map(
      [...map.entries()].map(([k, inner]) => [
        k,
        [...inner.values()].sort(
          (a, b) => compareUtf8Bytes(a.club, b.club) || compareUtf8Bytes(a.name, b.name),
        ),
      ]),
    );
  return {
    topScorerContexts: sortContexts(topScorerContexts),
    goldenGloveContexts: sortContexts(goldenGloveContexts),
  };
}

export type ReportValidationQuery = {
  category?: string;
  severity?: string;
  expectedRevision: string;
  page?: number;
  pageSize?: number;
  reviewedContentDigest?: string;
  reviewedBasisDigest?: string;
};
export type ReportReview = {
  expectedRevision: string;
  expectedCaseRevision: string;
  expectedMatchRevision: string;
  reviewedContentDigest: string;
  reviewedBasisDigest: string;
  baseOfficialReportVersionId?: string;
};
export type CorrectionCreation = {
  expectedMatchRevision: string;
  expectedCaseRevision: string;
  baseOfficialReportVersionId: string;
  correctionReason: string;
};
export type ReportProcessing = {
  expectedRevision: string;
  expectedCaseRevision: string;
  submittedVersionId: string;
  reason: string;
};
export type ReportSuccessor = {
  expectedRevision?: string;
  expectedCaseRevision: string;
  expectedMatchRevision?: string;
  baseOfficialReportVersionId?: string;
  correctionReason?: string;
};
export type ReportSave = {
  expectedRevision: string;
  expectedCaseRevision: string;
  reviewedScheduleRevisionId?: string;
  content: {
    actualKickoff?: string | null;
    actualEnd?: string | null;
    refereeName?: string | null;
    originalReportReference?: string | null;
    signatureCrossChecked?: boolean;
    discrepancyReason?: string | null;
    historicalScheduleRevisionId?: string | null;
    reconciliationRequested?: boolean;
    enteredHomeScore?: number | null;
    enteredAwayScore?: number | null;
    goals?: {
      id?: string;
      appearancePlayerId: string;
      goalTypeId: string;
      mainMinute: number;
      addedMinute: number;
    }[];
    cards?: {
      id?: string;
      appearancePlayerId: string;
      cardTypeId: string;
      mainMinute: number;
      addedMinute: number;
    }[];
    appearances?: {
      id?: string;
      playerId: string;
      clubId: string;
      registrationVersionId: string;
      matchPositionCode: string;
    }[];
  };
};

/** Application interface for saved report assessment and processing. */
export class MatchReportsService {
  constructor(
    private readonly execution: BusinessExecutionService,
    private readonly activation: RegulationActivationService,
    private readonly audit: AuditWriterService,
  ) {}

  create(
    scope: BusinessExecutionScope,
    matchId: string,
    input: {
      expectedMatchRevision: string;
      expectedCaseRevision?: string;
      predecessorVersionId?: string;
    },
    key: string,
  ) {
    const intent = Object.freeze({ ...input });
    return this.execution.executeCritical(
      initialReportScope(scope, matchId, this.activation),
      async (context) => {
        const match = await context.db.match.findUniqueOrThrow({ where: { id: matchId } });
        return {
          action: 'MATCH_REPORT_DRAFT_CREATED',
          key,
          targetId: matchId,
          payload: {
            seasonId: match.seasonId,
            expectedMatchRevision: intent.expectedMatchRevision,
            contentDigest: resultsDigest(intent),
            ...(intent.expectedCaseRevision
              ? { expectedCaseRevision: intent.expectedCaseRevision }
              : {}),
            ...(intent.predecessorVersionId
              ? { predecessorVersionId: intent.predecessorVersionId }
              : {}),
          },
        };
      },
      async (context) => {
        const match = await context.db.match.findUniqueOrThrow({ where: { id: matchId } });
        const { resolvedAt } = await resolveEffectiveRegulationWithInstant(
          context,
          match.seasonId,
          this.activation,
        );
        assertRevision(match.revision, intent.expectedMatchRevision);
        if (
          match.officialReportVersionId ||
          match.state === 'POSTPONED' ||
          !match.currentScheduleRevisionId
        )
          throw conflict();
        if (context.executionActor?.kind !== 'ACCOUNT') throw denied();
        const accountId = context.executionActor.accountId;
        let reportCase = await context.db.matchReportCase.findUnique({ where: { matchId } });
        let created;
        if (reportCase) {
          if (
            !intent.expectedCaseRevision ||
            !intent.predecessorVersionId ||
            reportCase.currentDraftVersionId
          )
            throw conflict();
          assertRevision(reportCase.revision, intent.expectedCaseRevision);
          const source = await context.db.matchReportVersion.findFirst({
            where: {
              id: intent.predecessorVersionId,
              caseId: reportCase.id,
              baseOfficialReportVersionId: null,
            },
          });
          if (
            !source ||
            !canCopyReportSuccessor(source.state) ||
            (await context.db.matchReportVersion.count({ where: { matchId, state: 'PENDING' } }))
          )
            throw conflict();
          const latest = await context.db.matchReportVersion.findFirstOrThrow({
            where: { caseId: reportCase.id },
            orderBy: { versionNumber: 'desc' },
          });
          if (latest.id !== source.id) throw conflict('BASIS_CHANGED');
          created = await copyReport(context, source, accountId, latest.versionNumber + 1, {
            predecessorVersionId: source.id,
            baseOfficialReportVersionId: null,
            correctionReason: null,
          });
          await context.db.matchReportCase.update({
            where: { id: reportCase.id },
            data: {
              currentDraftVersionId: created.id,
              revision: { increment: 1 },
              updatedAt: resolvedAt,
            },
          });
        } else {
          if (intent.expectedCaseRevision || intent.predecessorVersionId)
            throw conflict('BASIS_CHANGED');
          reportCase = await context.db.matchReportCase.create({
            data: { matchId, seasonId: match.seasonId },
          });
          created = await context.db.matchReportVersion.create({
            data: {
              matchId,
              seasonId: match.seasonId,
              caseId: reportCase.id,
              versionNumber: 1,
              preparedBy: accountId,
            },
          });
          await context.db.matchReportCase.update({
            where: { id: reportCase.id },
            data: { currentDraftVersionId: created.id },
          });
          await context.db.matchReportScheduleBasis.create({
            data: {
              reportVersionId: created.id,
              matchId,
              reviewedScheduleRevisionId: match.currentScheduleRevisionId,
            },
          });
        }
        await this.audit.append(context, {
          action: 'MATCH_REPORT_DRAFT_CREATED',
          actor: context.executionActor,
          objectKind: 'MatchReportCase',
          objectId: reportCase.id,
          seasonId: match.seasonId,
          outcome: 'SUCCESS',
          after: {
            matchId,
            reportVersionId: created.id,
            revision: created.revision.toString(),
            state: created.state,
          },
        });
        await context.recheckAuthority();
        return {
          status: 201,
          data: { id: created.id, revision: created.revision.toString(), relatedId: matchId },
        };
      },
      async (_context, result) => result,
    );
  }

  async createCorrection(
    scope: BusinessExecutionScope,
    matchId: string,
    input: CorrectionCreation,
    key: string,
  ) {
    const intent = Object.freeze({
      ...input,
      correctionReason: businessText(input.correctionReason, 'reason'),
    });
    return this.execution.executeCritical(
      correctionScope(scope, matchId, this.activation),
      async (context) => {
        const match = await context.db.match.findUniqueOrThrow({ where: { id: matchId } });
        return {
          action: 'OFFICIAL_RESULT_CORRECTION_CREATED',
          key,
          targetId: matchId,
          payload: {
            seasonId: match.seasonId,
            baseOfficialReportVersionId: intent.baseOfficialReportVersionId,
            expectedMatchRevision: intent.expectedMatchRevision,
            expectedCaseRevision: intent.expectedCaseRevision,
            reason: intent.correctionReason,
            contentDigest: resultsDigest(intent),
          },
        };
      },
      async (context) => {
        const match = await context.db.match.findUniqueOrThrow({ where: { id: matchId } });
        await resolveEffectiveRegulationWithInstant(context, match.seasonId, this.activation);
        if (match.officialReportVersionId !== intent.baseOfficialReportVersionId)
          throw conflict('BASIS_CHANGED');
        assertRevision(match.revision, intent.expectedMatchRevision);
        const reportCase = await context.db.matchReportCase.findUniqueOrThrow({
          where: { matchId },
        });
        assertRevision(reportCase.revision, intent.expectedCaseRevision);
        if (reportCase.currentDraftVersionId) throw conflict();
        const source = await context.db.matchReportVersion.findUniqueOrThrow({
          where: { id: intent.baseOfficialReportVersionId },
        });
        if (context.executionActor?.kind !== 'ACCOUNT') throw denied();
        const last = await context.db.matchReportVersion.findFirstOrThrow({
          where: { caseId: reportCase.id },
          orderBy: { versionNumber: 'desc' },
        });
        const created = await copyReport(
          context,
          source,
          context.executionActor.accountId,
          last.versionNumber + 1,
          { baseOfficialReportVersionId: source.id, correctionReason: intent.correctionReason },
        );
        await context.db.matchReportCase.update({
          where: { id: reportCase.id },
          data: {
            currentDraftVersionId: created.id,
            revision: { increment: 1 },
            updatedAt: await context.now(),
          },
        });
        await this.audit.append(context, {
          action: 'OFFICIAL_RESULT_CORRECTION_CREATED',
          actor: context.executionActor,
          objectKind: 'MatchReportCase',
          objectId: reportCase.id,
          seasonId: match.seasonId,
          outcome: 'SUCCESS',
          reason: intent.correctionReason,
          after: {
            matchId,
            reportVersionId: created.id,
            revision: created.revision.toString(),
            state: created.state,
            baseOfficialReportVersionId: source.id,
          },
        });
        await context.recheckAuthority();
        return {
          status: 201,
          data: { id: created.id, revision: created.revision.toString(), relatedId: matchId },
        };
      },
      async (_context, result) => result,
    );
  }

  async process(
    scope: BusinessExecutionScope,
    versionId: string,
    action: 'return' | 'reject' | 'withdraw',
    input: ReportProcessing,
    mode: 'ANY' | 'INITIAL_ONLY' | 'CORRECTION_ONLY' = 'ANY',
  ) {
    const initialOnly = mode === 'INITIAL_ONLY';
    const correctionOnly = mode === 'CORRECTION_ONLY';
    const intent = Object.freeze({ ...input, reason: businessText(input.reason, 'reason') });
    const transitions = {
      return: { state: 'RETURNED', audit: 'MATCH_REPORT_RETURNED' },
      reject: { state: 'REJECTED', audit: 'MATCH_REPORT_REJECTED' },
      withdraw: { state: 'WITHDRAWN', audit: 'MATCH_REPORT_WITHDRAWN' },
    } as const;
    if (!Object.hasOwn(transitions, action)) throw invalid();
    return this.execution.execute(
      reportScope(scope, versionId, action === 'withdraw' ? 'PREPARE' : 'DECIDE', this.activation),
      async (context) => {
        const report = await context.db.matchReportVersion.findUniqueOrThrow({
          where: { id: versionId },
        });
        if (initialOnly && report.baseOfficialReportVersionId) throw invalid();
        if (correctionOnly && !report.baseOfficialReportVersionId) throw invalid();
        const reportCase = await context.db.matchReportCase.findUniqueOrThrow({
          where: { id: report.caseId },
        });
        assertRevision(report.revision, intent.expectedRevision);
        assertRevision(reportCase.revision, intent.expectedCaseRevision);
        if (report.state !== 'PENDING' || intent.submittedVersionId !== versionId) throw conflict();
        if (context.executionActor?.kind !== 'ACCOUNT') throw denied();
        const accountId = context.executionActor.accountId;
        if (
          action === 'withdraw'
            ? report.preparedBy !== accountId
            : report.preparedBy === accountId ||
              !!(await context.db.matchReportVersionEditor.count({
                where: { versionId, accountId },
              }))
        )
          throw denied();
        const { resolvedAt } = await resolveEffectiveRegulationWithInstant(
          context,
          report.seasonId,
          this.activation,
        );
        const transition = transitions[action];
        const updated = await context.db.matchReportVersion.update({
          where: { id: versionId },
          data: {
            state: transition.state,
            decidedBy: accountId,
            decidedAt: resolvedAt,
            decisionReason: intent.reason,
            revision: { increment: 1 },
          },
        });
        await context.db.matchReportCase.update({
          where: { id: report.caseId },
          data: { revision: { increment: 1 }, updatedAt: resolvedAt },
        });
        await this.audit.append(context, {
          action: transition.audit,
          actor: context.executionActor,
          objectKind: 'MatchReportCase',
          objectId: report.caseId,
          seasonId: report.seasonId,
          outcome: 'SUCCESS',
          reason: intent.reason,
          before: {
            matchId: report.matchId,
            reportVersionId: versionId,
            revision: report.revision.toString(),
            state: report.state,
          },
          after: {
            matchId: report.matchId,
            reportVersionId: versionId,
            revision: updated.revision.toString(),
            state: updated.state,
          },
        });
        await context.recheckAuthority();
        return { id: versionId, revision: updated.revision.toString(), state: updated.state };
      },
    );
  }

  async successor(
    scope: BusinessExecutionScope,
    versionId: string,
    input: ReportSuccessor,
    key: string,
    correctionOnly = false,
  ) {
    const intent = Object.freeze({
      ...input,
      ...(input.correctionReason === undefined
        ? {}
        : { correctionReason: businessText(input.correctionReason, 'reason') }),
    });
    return this.execution.executeCritical(
      reportScope(scope, versionId, 'PREPARE', this.activation),
      async (context) => {
        const report = await context.db.matchReportVersion.findUniqueOrThrow({
          where: { id: versionId },
        });
        if (correctionOnly && !report.baseOfficialReportVersionId) throw invalid();
        return {
          action: report.baseOfficialReportVersionId
            ? 'OFFICIAL_RESULT_CORRECTION_SUCCESSOR_CREATED'
            : 'MATCH_REPORT_DRAFT_CREATED',
          key,
          targetId: report.matchId,
          payload: {
            seasonId: report.seasonId,
            ...(intent.expectedMatchRevision
              ? { expectedMatchRevision: intent.expectedMatchRevision }
              : {}),
            expectedCaseRevision: intent.expectedCaseRevision,
            predecessorVersionId: versionId,
            contentDigest: resultsDigest(intent),
            ...(report.baseOfficialReportVersionId
              ? {
                  baseOfficialReportVersionId: intent.baseOfficialReportVersionId ?? '',
                  ...(intent.expectedRevision !== undefined
                    ? { expectedRevision: intent.expectedRevision }
                    : {}),
                  reason: intent.correctionReason ?? '',
                }
              : {}),
          },
        };
      },
      async (context) => {
        const source = await context.db.matchReportVersion.findUniqueOrThrow({
          where: { id: versionId },
        });
        if (correctionOnly && !source.baseOfficialReportVersionId) throw invalid();
        const reportCase = await context.db.matchReportCase.findUniqueOrThrow({
          where: { id: source.caseId },
        });
        const match = await context.db.match.findUniqueOrThrow({ where: { id: source.matchId } });
        const { resolvedAt } = await resolveEffectiveRegulationWithInstant(
          context,
          source.seasonId,
          this.activation,
        );
        if (
          source.baseOfficialReportVersionId
            ? !intent.baseOfficialReportVersionId ||
              match.officialReportVersionId !== intent.baseOfficialReportVersionId
            : match.officialReportVersionId !== null
        )
          throw conflict('BASIS_CHANGED');
        if (intent.expectedRevision !== undefined)
          assertRevision(source.revision, intent.expectedRevision);
        assertRevision(reportCase.revision, intent.expectedCaseRevision);
        if (intent.expectedMatchRevision !== undefined)
          assertRevision(match.revision, intent.expectedMatchRevision);
        if (!canCopyReportSuccessor(source.state) || reportCase.currentDraftVersionId)
          throw conflict();
        if (context.executionActor?.kind !== 'ACCOUNT') throw denied();
        const last = await context.db.matchReportVersion.findFirstOrThrow({
          where: { caseId: source.caseId },
          orderBy: { versionNumber: 'desc' },
        });
        const created = await copyReport(
          context,
          source,
          context.executionActor.accountId,
          last.versionNumber + 1,
          {
            predecessorVersionId: source.id,
            baseOfficialReportVersionId: source.baseOfficialReportVersionId
              ? intent.baseOfficialReportVersionId!
              : null,
            correctionReason: source.baseOfficialReportVersionId ? intent.correctionReason! : null,
          },
        );
        await context.db.matchReportCase.update({
          where: { id: source.caseId },
          data: {
            currentDraftVersionId: created.id,
            revision: { increment: 1 },
            updatedAt: resolvedAt,
          },
        });
        await this.audit.append(context, {
          action: source.baseOfficialReportVersionId
            ? 'OFFICIAL_RESULT_CORRECTION_SUCCESSOR_CREATED'
            : 'MATCH_REPORT_DRAFT_CREATED',
          actor: context.executionActor,
          objectKind: 'MatchReportCase',
          objectId: source.caseId,
          seasonId: source.seasonId,
          outcome: 'SUCCESS',
          reason: intent.correctionReason,
          after: {
            matchId: match.id,
            reportVersionId: created.id,
            revision: created.revision.toString(),
            state: created.state,
            ...(source.baseOfficialReportVersionId
              ? {
                  baseOfficialReportVersionId: intent.baseOfficialReportVersionId!,
                  predecessorVersionId: source.id,
                }
              : {}),
          },
        });
        await context.recheckAuthority();
        return {
          status: 201,
          data: { id: created.id, revision: created.revision.toString(), relatedId: match.id },
        };
      },
      async (_context, result) => result,
    );
  }

  async save(
    scope: BusinessExecutionScope,
    versionId: string,
    input: ReportSave,
    key: string,
    correctionOnly = false,
  ) {
    const intent: ReportSave = structuredClone(input);
    const editsScheduleEvidence =
      intent.content.discrepancyReason !== undefined ||
      intent.content.historicalScheduleRevisionId !== undefined ||
      intent.content.reconciliationRequested !== undefined;
    const reviewedScheduleRevisionId =
      intent.reviewedScheduleRevisionId === undefined
        ? undefined
        : uuid(intent.reviewedScheduleRevisionId);
    if (editsScheduleEvidence && !reviewedScheduleRevisionId) throw invalid();
    if (
      Object.keys(intent.content).some(
        (field) =>
          ![
            'actualKickoff',
            'actualEnd',
            'refereeName',
            'originalReportReference',
            'signatureCrossChecked',
            'discrepancyReason',
            'historicalScheduleRevisionId',
            'reconciliationRequested',
            'enteredHomeScore',
            'enteredAwayScore',
            'goals',
            'cards',
            'appearances',
          ].includes(field),
      )
    )
      throw invalid();
    for (const field of ['actualKickoff', 'actualEnd'] as const) {
      const value = intent.content[field];
      if (value !== undefined && value !== null)
        intent.content[field] = parseUtcInstant(value).toISOString();
    }
    if (intent.content.refereeName !== undefined && intent.content.refereeName !== null)
      intent.content.refereeName = businessText(intent.content.refereeName, 'name');
    if (intent.content.discrepancyReason !== undefined && intent.content.discrepancyReason !== null)
      intent.content.discrepancyReason = businessText(intent.content.discrepancyReason, 'reason');
    if (
      intent.content.historicalScheduleRevisionId !== undefined &&
      intent.content.historicalScheduleRevisionId !== null
    )
      intent.content.historicalScheduleRevisionId = uuid(
        intent.content.historicalScheduleRevisionId,
      );
    if (
      intent.content.originalReportReference !== undefined &&
      intent.content.originalReportReference !== null
    ) {
      const text = normalizeMultilineText(intent.content.originalReportReference);
      if (
        !text ||
        [...text].length > 500 ||
        text.includes('\0') ||
        Buffer.from(text).toString() !== text
      )
        throw invalid();
      intent.content.originalReportReference = text;
    }
    for (const value of [
      intent.content.signatureCrossChecked,
      intent.content.reconciliationRequested,
    ])
      if (value !== undefined && typeof value !== 'boolean') throw invalid();
    for (const score of [intent.content.enteredHomeScore, intent.content.enteredAwayScore])
      if (
        score !== undefined &&
        score !== null &&
        (!Number.isSafeInteger(score) || score < 0 || score > 2147483647)
      )
        throw invalid();
    for (const kind of ['goals', 'cards', 'appearances'] as const) {
      const rows = intent.content[kind];
      if (rows === undefined) continue;
      if (!Array.isArray(rows)) throw invalid();
      const ids = new Set<string>();
      for (const row of rows) {
        if (!row || typeof row !== 'object' || Array.isArray(row)) throw invalid();
        if (row.id !== undefined) {
          row.id = uuid(row.id);
          if (ids.has(row.id)) throw invalid();
          ids.add(row.id);
        }
        if (kind === 'appearances') {
          const a = row as NonNullable<ReportSave['content']['appearances']>[number];
          if (
            Object.keys(a).some(
              (k) =>
                ![
                  'id',
                  'playerId',
                  'clubId',
                  'registrationVersionId',
                  'matchPositionCode',
                ].includes(k),
            ) ||
            typeof a.matchPositionCode !== 'string'
          )
            throw invalid();
          a.playerId = uuid(a.playerId);
          a.clubId = uuid(a.clubId);
          a.registrationVersionId = uuid(a.registrationVersionId);
        } else {
          const e = row as NonNullable<ReportSave['content']['goals']>[number] & {
            cardTypeId: string;
          };
          const type = kind === 'goals' ? 'goalTypeId' : 'cardTypeId';
          if (
            Object.keys(e).some(
              (k) => !['id', 'appearancePlayerId', type, 'mainMinute', 'addedMinute'].includes(k),
            ) ||
            !validReportMinute(e.mainMinute, e.addedMinute)
          )
            throw invalid();
          e.appearancePlayerId = uuid(e.appearancePlayerId);
          e[type] = uuid(e[type]);
        }
      }
    }
    return this.execution.executeCritical(
      reportScope(
        scope,
        versionId,
        'PREPARE',
        this.activation,
        intent.content.appearances?.map((a) => a.registrationVersionId),
      ),
      async (context) => {
        const report = await context.db.matchReportVersion.findUniqueOrThrow({
          where: { id: versionId },
        });
        if (correctionOnly && !report.baseOfficialReportVersionId) throw invalid();
        return {
          action: 'MATCH_REPORT_DRAFT_SAVED',
          key,
          targetId: versionId,
          payload: {
            seasonId: report.seasonId,
            expectedRevision: intent.expectedRevision,
            expectedCaseRevision: intent.expectedCaseRevision,
            contentDigest: resultsDigest(
              editsScheduleEvidence
                ? { reviewedScheduleRevisionId, content: intent.content }
                : intent.content,
            ),
          },
        };
      },
      async (context) => {
        const report = await context.db.matchReportVersion.findUniqueOrThrow({
          where: { id: versionId },
        });
        if (correctionOnly && !report.baseOfficialReportVersionId) throw invalid();
        const reportCase = await context.db.matchReportCase.findUniqueOrThrow({
          where: { id: report.caseId },
        });
        const match = await context.db.match.findUniqueOrThrow({ where: { id: report.matchId } });
        const { resolvedAt } = await resolveEffectiveRegulationWithInstant(
          context,
          report.seasonId,
          this.activation,
        );
        if (report.baseOfficialReportVersionId !== match.officialReportVersionId)
          throw conflict('BASIS_CHANGED');
        assertRevision(report.revision, intent.expectedRevision);
        assertRevision(reportCase.revision, intent.expectedCaseRevision);
        if (editsScheduleEvidence && reviewedScheduleRevisionId !== match.currentScheduleRevisionId)
          throw conflict('BASIS_CHANGED');
        if (report.state !== 'DRAFT' || reportCase.currentDraftVersionId !== versionId)
          throw conflict();
        if (context.executionActor?.kind !== 'ACCOUNT') throw denied();
        const accountId = context.executionActor.accountId;
        if (
          report.baseOfficialReportVersionId &&
          report.baseOfficialReportVersionId !== match.officialReportVersionId
        )
          throw conflict('BASIS_CHANGED');
        const actualKickoff =
          intent.content.actualKickoff === undefined
            ? report.actualKickoff
            : intent.content.actualKickoff === null
              ? null
              : parseUtcInstant(intent.content.actualKickoff);
        const actualEnd =
          intent.content.actualEnd === undefined
            ? report.actualEnd
            : intent.content.actualEnd === null
              ? null
              : parseUtcInstant(intent.content.actualEnd);
        if (actualEnd && (!actualKickoff || actualEnd <= actualKickoff)) throw invalid();
        let regulationVersionId = report.regulationVersionId;
        if (intent.content.actualKickoff !== undefined) {
          regulationVersionId = null;
          if (actualKickoff) {
            const catalogs = await context.db.regulationVersion.findMany({
              where: {
                seasonId: report.seasonId,
                state: { in: ['EFFECTIVE', 'SUPERSEDED'] },
                approvedAt: { not: null },
                activeFrom: { lte: actualKickoff },
                OR: [{ activeUntil: null }, { activeUntil: { gt: actualKickoff } }],
              },
            });
            regulationVersionId = catalogs.length === 1 ? catalogs[0].id : null;
          }
          await context.db.matchReportVersion.update({
            where: { id: versionId },
            data: { regulationVersionId },
          });
        }
        const { appearances, goals, cards } = intent.content;
        const where = { reportVersionId: versionId };
        const oldGoals = await context.db.goalEvent.findMany({ where });
        const oldCards = await context.db.cardEvent.findMany({ where });
        for (const [events, old] of [
          [goals, oldGoals],
          [cards, oldCards],
        ] as const) {
          if (events?.some((e) => e.id && !old.some((o) => o.id === e.id))) throw invalid();
        }
        if (goals) await context.db.goalEvent.deleteMany({ where });
        if (cards) await context.db.cardEvent.deleteMany({ where });
        if (appearances) {
          const old = await context.db.appearance.findMany({ where });
          const keep = new Set(appearances.map((a) => a.id));
          if (
            new Set(appearances.map((a) => a.playerId)).size !== appearances.length ||
            appearances.some(
              (a) => a.id && !old.some((o) => o.id === a.id && o.playerId === a.playerId),
            )
          )
            throw invalid();
          const removed = old.filter((o) => !keep.has(o.id)).map((o) => o.id);
          if (
            (!cards && oldCards.some((e) => removed.includes(e.appearanceId))) ||
            (!goals && oldGoals.some((e) => removed.includes(e.appearanceId)))
          )
            throw invalid();
          await context.db.appearance.deleteMany({ where: { ...where, id: { in: removed } } });
          const registrations = await context.db.registrationVersion.findMany({
            where: {
              id: { in: appearances.map((a) => a.registrationVersionId) },
              state: 'VALID',
              seasonId: report.seasonId,
            },
            select: {
              id: true,
              caseId: true,
              shirtNumber: true,
              officialSnapshot: true,
              registration: {
                select: { playerId: true, clubId: true, player: { select: { fullName: true } } },
              },
            },
          });
          const sources = new Map(registrations.map((r) => [r.id, r]));
          const positions = await context.db.position.findMany({
            where: { code: { in: appearances.map((a) => a.matchPositionCode) } },
            select: { code: true },
          });
          const positionCodes = new Set(positions.map((p) => p.code));
          for (const a of appearances) {
            const source = sources.get(a.registrationVersionId);
            if (
              !source?.shirtNumber ||
              source.registration.playerId !== a.playerId ||
              source.registration.clubId !== a.clubId ||
              ![match.homeClubId, match.awayClubId].includes(a.clubId) ||
              !positionCodes.has(a.matchPositionCode)
            )
              throw invalid();
            const snapshot = source.officialSnapshot;
            const identity =
              snapshot && typeof snapshot === 'object' && !Array.isArray(snapshot)
                ? snapshot.player
                : null;
            const recordedName =
              identity &&
              typeof identity === 'object' &&
              !Array.isArray(identity) &&
              typeof identity.fullName === 'string'
                ? identity.fullName
                : source.registration.player.fullName;
            const data = {
              playerId: a.playerId,
              clubId: a.clubId,
              registrationCaseId: source.caseId,
              registrationVersionId: source.id,
              shirtNumber: source.shirtNumber,
              recordedName,
              matchPositionCode: a.matchPositionCode,
            };
            context.assertLockCoverage(recordedRegistrationLocks(a.playerId, [data]));
            if (a.id) await context.db.appearance.update({ where: { id: a.id }, data });
            else await context.db.appearance.create({ data: { ...where, ...data } });
          }
        }
        // Drafts may be incomplete. Check both retained and replaced events against
        // the enabled kickoff catalog without running the full submission assessment.
        const goalIds = [...new Set((goals ?? oldGoals).map((e) => e.goalTypeId))];
        const cardIds = [...new Set((cards ?? oldCards).map((e) => e.cardTypeId))];
        if (
          (goalIds.length &&
            (!regulationVersionId ||
              (await context.db.goalType.count({
                where: { id: { in: goalIds }, regulationVersionId, enabled: true },
              })) !== goalIds.length)) ||
          (cardIds.length &&
            (!regulationVersionId ||
              (await context.db.cardType.count({
                where: { id: { in: cardIds }, regulationVersionId, enabled: true },
              })) !== cardIds.length))
        )
          throw invalid('Loại sự kiện không thuộc danh mục áp dụng tại giờ bắt đầu.');
        if (goals?.length || cards?.length) {
          const roster = await context.db.appearance.findMany({ where });
          for (const e of [...(goals ?? []), ...(cards ?? [])]) {
            const appearanceId = roster.find((a) => a.playerId === e.appearancePlayerId)?.id;
            if (!appearanceId) throw invalid();
            const data = {
              ...where,
              id: e.id,
              appearanceId,
              mainMinute: e.mainMinute,
              addedMinute: e.addedMinute,
            };
            if ('goalTypeId' in e)
              await context.db.goalEvent.create({
                data: {
                  ...data,
                  createdAt: oldGoals.find((o) => o.id === e.id)?.createdAt,
                  goalTypeId: e.goalTypeId,
                },
              });
            else
              await context.db.cardEvent.create({
                data: {
                  ...data,
                  createdAt: oldCards.find((o) => o.id === e.id)?.createdAt,
                  cardTypeId: e.cardTypeId,
                },
              });
          }
        }
        const updated = await context.db.matchReportVersion.update({
          where: { id: versionId },
          data: {
            enteredHomeScore: intent.content.enteredHomeScore,
            enteredAwayScore: intent.content.enteredAwayScore,
            actualKickoff,
            actualEnd,
            refereeName: intent.content.refereeName,
            originalReportReference: intent.content.originalReportReference,
            ...(intent.content.signatureCrossChecked === undefined &&
            (intent.content.originalReportReference === undefined ||
              intent.content.originalReportReference === report.originalReportReference)
              ? {}
              : {
                  signatureCheckedBy: intent.content.signatureCrossChecked ? accountId : null,
                  signatureCheckedAt: intent.content.signatureCrossChecked ? resolvedAt : null,
                }),
            revision: { increment: 1 },
          },
        });
        if (editsScheduleEvidence && reviewedScheduleRevisionId) {
          const reviewedSchedule = await context.db.matchScheduleRevision.findFirst({
            where: { id: reviewedScheduleRevisionId, matchId: match.id },
            select: { id: true, number: true, allocationState: true, changeVersionId: true },
          });
          if (!reviewedSchedule) throw invalid();
          const previousBasis = await context.db.matchReportScheduleBasis.findUnique({
            where: { reportVersionId: versionId },
          });
          const sameSchedule =
            previousBasis?.reviewedScheduleRevisionId === reviewedScheduleRevisionId;
          const reviewedEvidence = {
            discrepancyReason:
              intent.content.discrepancyReason !== undefined
                ? intent.content.discrepancyReason
                : sameSchedule
                  ? (previousBasis?.discrepancyReason ?? null)
                  : null,
            historicalScheduleRevisionId:
              intent.content.historicalScheduleRevisionId !== undefined
                ? intent.content.historicalScheduleRevisionId
                : sameSchedule
                  ? (previousBasis?.historicalScheduleRevisionId ?? null)
                  : null,
            reconciliationRequested:
              intent.content.reconciliationRequested !== undefined
                ? intent.content.reconciliationRequested
                : sameSchedule
                  ? (previousBasis?.reconciliationRequested ?? false)
                  : false,
          };
          if (reviewedEvidence.historicalScheduleRevisionId) {
            const historicalSchedule = await context.db.matchScheduleRevision.findFirst({
              where: { id: reviewedEvidence.historicalScheduleRevisionId, matchId: match.id },
              select: { id: true, number: true, allocationState: true },
            });
            if (
              !historicalSchedule ||
              historicalSchedule.number > reviewedSchedule.number ||
              historicalSchedule.allocationState !== 'ALLOCATED' ||
              (reviewedEvidence.reconciliationRequested &&
                reviewedSchedule.changeVersionId !== null &&
                historicalSchedule.number >= reviewedSchedule.number)
            )
              throw invalid(
                'Lịch lịch sử làm căn cứ phải là bản phân bổ hợp lệ trước lịch hiện hành của đúng trận đấu.',
              );
          }
          if (
            reviewedEvidence.reconciliationRequested &&
            (!reviewedEvidence.historicalScheduleRevisionId || !reviewedEvidence.discrepancyReason)
          )
            throw invalid('Cần lịch sử lịch đấu và căn cứ sai lệch để yêu cầu đối soát.');
          await context.db.matchReportScheduleBasis.upsert({
            where: { reportVersionId: versionId },
            create: {
              reportVersionId: versionId,
              matchId: match.id,
              reviewedScheduleRevisionId,
              ...reviewedEvidence,
            },
            update: {
              reviewedScheduleRevisionId,
              ...reviewedEvidence,
            },
          });
        }
        await context.db.matchReportVersionEditor.upsert({
          where: { versionId_accountId: { versionId, accountId } },
          create: { versionId, accountId },
          update: {},
        });
        await context.db.matchReportCase.update({
          where: { id: report.caseId },
          data: { revision: { increment: 1 }, updatedAt: resolvedAt },
        });
        await this.audit.append(context, {
          action: 'MATCH_REPORT_DRAFT_SAVED',
          actor: context.executionActor,
          objectKind: 'MatchReportCase',
          objectId: report.caseId,
          seasonId: report.seasonId,
          outcome: 'SUCCESS',
          before: {
            matchId: match.id,
            reportVersionId: versionId,
            revision: report.revision.toString(),
            state: report.state,
          },
          after: {
            matchId: match.id,
            reportVersionId: versionId,
            revision: updated.revision.toString(),
            state: updated.state,
          },
        });
        await context.recheckAuthority();
        return { status: 200, data: { id: versionId, revision: updated.revision.toString() } };
      },
      async (_context, result) => result,
    );
  }

  /** Explicitly review a replacement baseline; ordinary Save never rebases a correction. */
  reviewCorrectionBaseline(
    scope: BusinessExecutionScope,
    versionId: string,
    input: ReportReview & { baseOfficialReportVersionId: string; correctionReason: string },
  ) {
    const intent = Object.freeze({
      ...input,
      correctionReason: businessText(input.correctionReason, 'reason'),
    });
    return this.execution.execute(
      reportScope(scope, versionId, 'PREPARE', this.activation),
      async (context) => {
        const initial = await context.db.matchReportVersion.findUniqueOrThrow({
          where: { id: versionId },
        });
        const { resolvedAt } = await resolveEffectiveRegulationWithInstant(
          context,
          initial.seasonId,
          this.activation,
        );
        const assessment = await assessReport(context, versionId);
        const { report, match } = assessment;
        const reportCase = await context.db.matchReportCase.findUniqueOrThrow({
          where: { id: report.caseId },
        });
        if (
          !report.baseOfficialReportVersionId ||
          report.state !== 'DRAFT' ||
          reportCase.currentDraftVersionId !== versionId
        )
          throw conflict();
        if (
          match.officialReportVersionId !== intent.baseOfficialReportVersionId ||
          assessment.contentDigest !== intent.reviewedContentDigest ||
          assessment.basisDigest !== intent.reviewedBasisDigest
        )
          throw conflict('BASIS_CHANGED');
        assertRevision(report.revision, intent.expectedRevision);
        assertRevision(reportCase.revision, intent.expectedCaseRevision);
        assertRevision(match.revision, intent.expectedMatchRevision);
        if (context.executionActor?.kind !== 'ACCOUNT') throw denied();
        const updated = await context.db.matchReportVersion.update({
          where: { id: versionId },
          data: {
            baseOfficialReportVersionId: intent.baseOfficialReportVersionId,
            correctionReason: intent.correctionReason,
            revision: { increment: 1 },
          },
        });
        await context.db.matchReportVersionEditor.upsert({
          where: {
            versionId_accountId: { versionId, accountId: context.executionActor.accountId },
          },
          create: {
            versionId,
            accountId: context.executionActor.accountId,
            firstEditedAt: resolvedAt,
          },
          update: {},
        });
        await context.db.matchReportCase.update({
          where: { id: report.caseId },
          data: { revision: { increment: 1 }, updatedAt: resolvedAt },
        });
        await this.audit.append(context, {
          action: 'OFFICIAL_RESULT_CORRECTION_BASELINE_REVIEWED',
          actor: context.executionActor,
          objectKind: 'MatchReportCase',
          objectId: report.caseId,
          seasonId: report.seasonId,
          outcome: 'SUCCESS',
          reason: intent.correctionReason,
          before: {
            matchId: match.id,
            reportVersionId: versionId,
            revision: report.revision.toString(),
            state: report.state,
            baseOfficialReportVersionId: report.baseOfficialReportVersionId,
          },
          after: {
            matchId: match.id,
            reportVersionId: versionId,
            revision: updated.revision.toString(),
            state: updated.state,
            baseOfficialReportVersionId: intent.baseOfficialReportVersionId,
          },
        });
        await context.recheckAuthority();
        return { id: versionId, revision: updated.revision.toString(), state: updated.state };
      },
    );
  }

  submit(
    scope: BusinessExecutionScope,
    versionId: string,
    input: ReportReview,
    mode: 'ANY' | 'INITIAL_ONLY' | 'CORRECTION_ONLY' = 'ANY',
  ) {
    const initialOnly = mode === 'INITIAL_ONLY';
    const correctionOnly = mode === 'CORRECTION_ONLY';
    const reviewed = Object.freeze({ ...input });
    return this.execution.execute(
      reportScope(scope, versionId, 'PREPARE', this.activation),
      async (context) => {
        const draft = await context.db.matchReportVersion.findUniqueOrThrow({
          where: { id: versionId },
          select: { seasonId: true, baseOfficialReportVersionId: true, correctionReason: true },
        });
        if (initialOnly && draft.baseOfficialReportVersionId) throw invalid();
        if (correctionOnly && (!draft.baseOfficialReportVersionId || !draft.correctionReason))
          throw invalid();
        const { resolvedAt } = await resolveEffectiveRegulationWithInstant(
          context,
          draft.seasonId,
          this.activation,
        );
        const assessment = await assessReport(context, versionId);
        const { report, match } = assessment;
        if (
          report.baseOfficialReportVersionId !== match.officialReportVersionId ||
          (reviewed.baseOfficialReportVersionId !== undefined &&
            report.baseOfficialReportVersionId !== reviewed.baseOfficialReportVersionId)
        )
          throw conflict('BASIS_CHANGED');
        assertRevision(report.revision, reviewed.expectedRevision);
        const reportCase = await context.db.matchReportCase.findUniqueOrThrow({
          where: { id: report.caseId },
        });
        assertRevision(reportCase.revision, reviewed.expectedCaseRevision);
        assertRevision(match.revision, reviewed.expectedMatchRevision);
        if (report.state !== 'DRAFT' || reportCase.currentDraftVersionId !== versionId)
          throw conflict();
        if (
          (report.baseOfficialReportVersionId ?? null) !== match.officialReportVersionId ||
          assessment.contentDigest !== reviewed.reviewedContentDigest ||
          assessment.basisDigest !== reviewed.reviewedBasisDigest
        )
          throw conflict('BASIS_CHANGED');
        if (
          await context.db.matchProgressionCorrectionVersion.count({
            where: { matchId: match.id, state: 'PENDING' },
          })
        )
          throw conflict('STATE_CONFLICT', 'Đang có đề nghị đảo tiến trình chờ xử lý.');
        if (assessment.findings.length) throw invalid('Biên bản còn phát hiện chặn.');
        if (
          await context.db.matchReportVersion.count({
            where: { matchId: match.id, state: 'PENDING', id: { not: versionId } },
          })
        )
          throw conflict('STATE_CONFLICT', 'Đang có biên bản chờ xử lý.');
        await context.recheckAuthority();
        const updated = await context.db.matchReportVersion.update({
          where: { id: versionId },
          data: { state: 'PENDING', submittedAt: resolvedAt, revision: { increment: 1 } },
        });
        await context.db.matchReportCase.update({
          where: { id: report.caseId },
          data: { currentDraftVersionId: null, revision: { increment: 1 }, updatedAt: resolvedAt },
        });
        await this.audit.append(context, {
          action: 'MATCH_REPORT_SUBMITTED',
          actor: context.executionActor!,
          objectKind: 'MatchReportCase',
          objectId: report.caseId,
          seasonId: report.seasonId,
          outcome: 'SUCCESS',
          before: {
            matchId: match.id,
            reportVersionId: report.id,
            revision: report.revision.toString(),
            state: report.state,
            reviewedContentDigest: assessment.contentDigest,
            reviewedBasisDigest: assessment.basisDigest,
          },
          after: {
            matchId: match.id,
            reportVersionId: report.id,
            revision: updated.revision.toString(),
            state: updated.state,
            reviewedContentDigest: assessment.contentDigest,
            reviewedBasisDigest: assessment.basisDigest,
          },
        });
        await context.recheckAuthority();
        return { id: versionId, revision: updated.revision.toString(), state: updated.state };
      },
    );
  }

  validate(
    scope: BusinessExecutionScope,
    versionId: string,
    query: ReportValidationQuery,
    correctionOnly = false,
  ) {
    const { page = 1, pageSize = 20 } = query;
    if (
      (query.category !== undefined &&
        ![
          'MATCH',
          'ACTUAL_TIME',
          'SCHEDULE',
          'REGISTRATION',
          'APPEARANCE',
          'GOAL',
          'CARD',
          'SCORE',
          'REFEREE',
          'AUTHORITY',
          'REVIEW',
        ].includes(query.category)) ||
      (query.severity !== undefined && query.severity !== 'BLOCKING') ||
      !Number.isSafeInteger(page) ||
      page < 1 ||
      page > 100000 ||
      (page - 1) * pageSize > 1000000 ||
      (page > 1 && (!query.reviewedContentDigest || !query.reviewedBasisDigest)) ||
      !Number.isSafeInteger(pageSize) ||
      pageSize < 1 ||
      pageSize > 100
    )
      throw invalid();
    return this.execution.execute(reportScope(scope, versionId, 'READ'), async (context) => {
      const assessment = await assessReport(context, versionId);
      if (correctionOnly && !assessment.report.baseOfficialReportVersionId) throw invalid();
      assertRevision(assessment.report.revision, query.expectedRevision);
      if (
        (query.reviewedContentDigest && query.reviewedContentDigest !== assessment.contentDigest) ||
        (query.reviewedBasisDigest && query.reviewedBasisDigest !== assessment.basisDigest)
      )
        throw conflict('BASIS_CHANGED');
      const countsByCategory: Record<string, number> = {};
      for (const finding of assessment.findings)
        countsByCategory[finding.category] = (countsByCategory[finding.category] ?? 0) + 1;
      const findings = assessment.findings.filter(
        (finding) =>
          (query.category === undefined || finding.category === query.category) &&
          (query.severity === undefined || finding.severity === query.severity),
      );
      return {
        versionId,
        validatedRevision: assessment.report.revision.toString(),
        contentDigest: assessment.contentDigest,
        basisDigest: assessment.basisDigest,
        totalFindings: assessment.findings.length,
        filteredTotal: findings.length,
        blockingCount: assessment.findings.length,
        countsByCategory,
        countsBySeverity: { BLOCKING: assessment.findings.length },
        findings: findings.slice((page - 1) * pageSize, page * pageSize),
        page,
        pageSize,
      };
    });
  }
}
