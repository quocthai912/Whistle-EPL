import type { Prisma, ResultEligibilityReviewVersion } from '../generated/prisma/client';
import { AuditWriterService } from '../audit/audit-writer.service';
import {
  assertRevision,
  businessText,
  conflict,
  denied,
  invalid,
  missing,
} from '../identity-access/accounts.dto';
import { hasSeasonRole } from '../identity-access/authority.policy';
import {
  BusinessExecutionService,
  snapshotBusinessScope,
  type BusinessExecutionScope,
} from '../platform/business-execution';
import type { TransactionContext } from '../platform/transaction-context';
import {
  assessRecordedRegistration,
  discoverRecordedRegistration,
} from '../registry-registration/registration-results-eligibility';
import type { RegulationActivationService } from '../season-regulations/regulation-activation.service';
import { resolveEffectiveRegulationWithInstant } from '../season-regulations/season-write-context';
import { assessReport, resultsDigest } from './report-validation';
import { SummaryEligibilityService } from '../statistics-reporting/summary-eligibility.service';
import type { ReportProcessing } from './match-reports.service';
import { discoverImpactReviewLocks, resultImpactReviewsProvider } from './results-dependency-facts';
import { reportPage } from './report-projection';
import { uuid } from '../identity-access/accounts.dto';

export type EligibilityDisposition =
  'VERIFIED_NO_IMPACT' | 'UC19_REQUIRED' | 'UNRESOLVED_OUT_OF_SCOPE';
export type EligibilityProposal = {
  expectedCaseRevision: string;
  predecessorVersionId?: string;
  assessedReportVersionId: string;
  disposition: EligibilityDisposition;
  evidence: string;
  rationale: string;
  reviewedBasisDigest?: string;
};
export type EligibilityReview = {
  expectedRevision: string;
  expectedCaseRevision: string;
  reviewedContentDigest: string;
  reviewedBasisDigest: string;
};

/** Decisions resolve a source cause only with a fresh Registry assessment of current official content. */
export class EligibilityReviewsService {
  constructor(
    private readonly execution: BusinessExecutionService,
    private readonly activation: RegulationActivationService,
    private readonly audit: AuditWriterService,
    private readonly summaries: SummaryEligibilityService,
  ) {}

  list(scope: BusinessExecutionScope, seasonId: string, query: Record<string, unknown>) {
    const { page, pageSize } = reportPage(query, ['matchId', 'sourceKind', 'holdState']);
    const matchId = query.matchId === undefined ? undefined : uuid(String(query.matchId));
    if (
      query.sourceKind !== undefined &&
      !['PLAYER_MASTER_CORRECTION', 'REGISTRATION_CORRECTION'].includes(String(query.sourceKind))
    )
      throw invalid();
    if (query.holdState !== undefined && !['OPEN', 'RESOLVED'].includes(String(query.holdState)))
      throw invalid();
    scope = snapshotBusinessScope(scope);
    return this.execution.execute(
      {
        ...scope,
        discover: async (db) => [
          ...((await scope.discover?.(db)) ?? []),
          ...((await db.season.count({ where: { id: seasonId } }))
            ? await discoverImpactReviewLocks(db, seasonId)
            : []),
        ],
        authority: async (context, now) => {
          await scope.authority(context, now);
          if (
            scope.principal.kind !== 'session' ||
            !(await hasSeasonRole(
              context.db,
              scope.principal.accountId,
              ['RESULTS_OFFICER', 'SEASON_MANAGER'],
              seasonId,
            ))
          )
            throw missing();
        },
      },
      async (context) => {
        const readiness = await resultImpactReviewsProvider.read(context, { seasonId });
        const causes = await context.db.resultEligibilityReviewCase.findMany({
          where: { seasonId, matchId },
          orderBy: [{ createdAt: 'desc' }, { id: 'asc' }],
          include: {
            resultEligibilityReviewVersions: { orderBy: { versionNumber: 'desc' }, take: 1 },
            playerMasterCorrectionBasis: {
              select: { player: { select: { fullName: true, code: true } } },
            },
            registrationCorrectionVersion: {
              select: {
                correctionCase: {
                  select: {
                    registration: {
                      select: { player: { select: { fullName: true, code: true } } },
                    },
                  },
                },
              },
            },
          },
        });
        const matches = await context.db.match.findMany({
          where: { id: { in: causes.map((c) => c.matchId) } },
        });
        const clubs = await context.db.club.findMany({
          where: { id: { in: matches.flatMap((m) => [m.homeClubId, m.awayClubId]) } },
        });
        const rows = causes
          .map((cause) => ({
            id: cause.id,
            matchId: cause.matchId,
            revision: cause.revision.toString(),
            affectedReportVersionId: cause.affectedReportVersionId,
            player: (() => {
              const player =
                cause.playerMasterCorrectionBasis?.player ??
                cause.registrationCorrectionVersion!.correctionCase.registration.player;
              return { name: player.fullName, code: player.code };
            })(),
            matchLabel: (() => {
              const match = matches.find((m) => m.id === cause.matchId)!;
              return `${clubs.find((c) => c.id === match.homeClubId)!.name} – ${clubs.find((c) => c.id === match.awayClubId)!.name}`;
            })(),
            sourceKind: cause.playerMasterCorrectionBasisId
              ? 'PLAYER_MASTER_CORRECTION'
              : 'REGISTRATION_CORRECTION',
            holdState:
              readiness.facts.causes.find((c) => c.caseId === cause.id)?.unresolved === false
                ? 'RESOLVED'
                : 'OPEN',
            latestVersionId: cause.resultEligibilityReviewVersions[0]?.id ?? null,
            state: cause.resultEligibilityReviewVersions[0]?.state ?? null,
          }))
          .filter(
            (row) =>
              (!query.sourceKind || row.sourceKind === query.sourceKind) &&
              (!query.holdState || row.holdState === query.holdState),
          );
        return {
          items: rows.slice((page - 1) * pageSize, page * pageSize),
          page,
          pageSize,
          total: rows.length,
        };
      },
    );
  }

  detail(scope: BusinessExecutionScope, id: string, versionTarget = false) {
    return this.execution.execute(this.scope(scope, id, versionTarget, 'READ'), async (context) => {
      const version = versionTarget
        ? await context.db.resultEligibilityReviewVersion.findUniqueOrThrow({ where: { id } })
        : null;
      const assessed = await this.assess(context, version?.caseId ?? id);
      const { cause, match } = assessed;
      const season = await context.db.season.findUniqueOrThrow({ where: { id: cause.seasonId } });
      const readiness = await resultImpactReviewsProvider.read(context, {
        seasonId: cause.seasonId,
      });
      const versions = await context.db.resultEligibilityReviewVersion.findMany({
        where: { caseId: cause.id },
        orderBy: { versionNumber: 'desc' },
      });
      const player = await context.db.player.findUniqueOrThrow({
        where: { id: assessed.playerId },
      });
      const clubs = await context.db.club.findMany({
        where: { id: { in: [match.homeClubId, match.awayClubId] } },
      });
      const original = await context.db.matchReportVersion.findUniqueOrThrow({
        where: { id: cause.affectedReportVersionId },
      });
      const currentReport = await context.db.matchReportVersion.findUniqueOrThrow({
        where: { id: match.officialReportVersionId! },
      });
      const sourceBasis = cause.playerMasterCorrectionBasisId
        ? await context.db.playerMasterCorrectionBasis
            .findUniqueOrThrow({ where: { id: cause.playerMasterCorrectionBasisId } })
            .then((b) => ({
              kind: 'PLAYER_MASTER_CORRECTION',
              reason: b.correctionReason,
              facts: b.correctedFacts,
            }))
        : await context.db.registrationCorrectionVersion
            .findUniqueOrThrow({
              where: { id: cause.registrationCorrectionVersionId! },
              include: { targetVersion: true, proposedVersion: true },
            })
            .then((c) => {
              const facts = (v: typeof c.targetVersion) => ({
                shirtNumber: v.shirtNumber,
                playingDisposition: v.playingDisposition,
                playingStart: v.playingStart?.toISOString() ?? null,
                playingEnd: v.playingEnd?.toISOString() ?? null,
                homegrownFinding: v.homegrownFinding,
                u21Finding: v.u21Finding,
              });
              return {
                kind: 'REGISTRATION_CORRECTION',
                reason: c.reason,
                evidence: c.basis,
                facts: { before: facts(c.targetVersion), after: facts(c.proposedVersion) },
              };
            });
      const accountId = scope.principal.kind === 'session' ? scope.principal.accountId : '';
      const command = version
        ? await context.db.auditRecord.findFirst({
            where: {
              objectId: cause.id,
              actorId: accountId,
              outcome: 'SUCCESS',
              afterData: { path: ['versionId'], equals: version.id },
              actionCode: {
                in: [
                  'RESULT_ELIGIBILITY_REVIEW_DRAFT_REVISED',
                  'RESULT_ELIGIBILITY_REVIEW_SUBMITTED',
                  'RESULT_ELIGIBILITY_REVIEW_RETURNED',
                  'RESULT_ELIGIBILITY_REVIEW_REJECTED',
                  'RESULT_ELIGIBILITY_REVIEW_WITHDRAWN',
                ],
              },
            },
            orderBy: [{ occurredAt: 'desc' }, { id: 'desc' }],
          })
        : null;
      const officer = await hasSeasonRole(
        context.db,
        accountId,
        ['RESULTS_OFFICER'],
        cause.seasonId,
      );
      const manager = await hasSeasonRole(
        context.db,
        accountId,
        ['SEASON_MANAGER'],
        cause.seasonId,
      );
      const editors = version
        ? await context.db.resultEligibilityReviewVersionEditor.findMany({
            where: { versionId: version.id },
            select: { accountId: true },
          })
        : [];
      const contributors = version
        ? await context.db.account.findMany({
            where: {
              id: { in: [...new Set([version.preparedBy, ...editors.map((e) => e.accountId)])] },
            },
            select: { id: true, fullName: true, personnelCode: true },
            orderBy: { personnelCode: 'asc' },
          })
        : [];
      const independent =
        version &&
        manager &&
        version.preparedBy !== accountId &&
        !editors.some((e) => e.accountId === accountId);
      const stale = version
        ? version.assessedReportVersionId !== match.officialReportVersionId ||
          version.eligibilityBasisDigest !== assessed.eligibility.eligibilityBasisDigest ||
          (version.reviewedSourceBasis as Prisma.JsonObject | null)?.sourceRevision !==
            assessed.sourceRevision
        : false;
      const allowedActions: string[] = [];
      if (season.state === 'OPEN') {
        if (!version && officer && !versions.some((v) => ['DRAFT', 'PENDING'].includes(v.state)))
          allowedActions.push('CREATE');
        if (version?.state === 'DRAFT' && officer) {
          allowedActions.push('SAVE');
          if (!stale) allowedActions.push('SUBMIT');
        }
        if (version?.state === 'PENDING') {
          if (officer && version.preparedBy === accountId) allowedActions.push('WITHDRAW');
          if (independent) {
            allowedActions.push('RETURN', 'REJECT');
            if (!stale) allowedActions.push('DECIDE');
          }
        }
      }
      return {
        id,
        caseId: cause.id,
        seasonId: cause.seasonId,
        matchId: match.id,
        revision: (version?.revision ?? cause.revision).toString(),
        expectedCaseRevision: cause.revision.toString(),
        affectedReportVersionId: cause.affectedReportVersionId,
        originalReportVersionNumber: original.versionNumber,
        assessedReportVersionId: match.officialReportVersionId,
        savedAssessedReportVersionId: version?.assessedReportVersionId ?? null,
        assessedReportVersionNumber: currentReport.versionNumber,
        sourceCauseId: assessed.sourceCauseId,
        sourceRevision: assessed.sourceRevision,
        matchLabel: `${clubs.find((c) => c.id === match.homeClubId)!.name} – ${clubs.find((c) => c.id === match.awayClubId)!.name}`,
        player: { name: player.fullName, code: player.code },
        source: sourceBasis,
        holdState:
          readiness.facts.causes.find((c) => c.caseId === cause.id)?.unresolved === false
            ? 'RESOLVED'
            : 'OPEN',
        remainingCauses: readiness.facts.causes.filter((c) => c.unresolved).length,
        currentBasisDigest: assessed.basisDigest,
        eligible: assessed.eligibility.eligible,
        stale,
        contentDigest: version ? await this.contentDigest(context, version) : null,
        proposedDisposition: version?.disposition ?? null,
        evidence: version?.evidence ?? '',
        rationale: version?.rationale ?? '',
        state: version?.state ?? null,
        versionNumber: version?.versionNumber ?? null,
        commandProof: command
          ? {
              action: command.actionCode,
              reason: command.reason,
              before: command.beforeData,
              after: command.afterData,
            }
          : null,
        versions: versions.map((v) => ({
          id: v.id,
          versionNumber: v.versionNumber,
          state: v.state,
          disposition: v.disposition,
          decisionReason: v.decisionReason,
        })),
        allowedActions,
        contributors,
      };
    });
  }

  inspectCause(scope: BusinessExecutionScope, caseId: string) {
    return this.execution.execute(this.scope(scope, caseId, false, 'READ'), async (context) => {
      const assessment = await this.assess(context, caseId);
      return {
        caseId,
        caseRevision: assessment.cause.revision.toString(),
        assessedReportVersionId: assessment.match.officialReportVersionId,
        sourceCauseId: assessment.sourceCauseId,
        sourceRevision: assessment.sourceRevision,
        basisDigest: assessment.basisDigest,
        eligible: assessment.eligibility.eligible,
      };
    });
  }

  inspect(scope: BusinessExecutionScope, versionId: string) {
    return this.execution.execute(this.scope(scope, versionId, true, 'READ'), async (context) => {
      const version = await context.db.resultEligibilityReviewVersion.findUniqueOrThrow({
        where: { id: versionId },
      });
      const assessment = await this.assess(context, version.caseId);
      return {
        version,
        caseRevision: assessment.cause.revision.toString(),
        contentDigest: await this.contentDigest(context, version),
        basisDigest: assessment.basisDigest,
      };
    });
  }

  validate(
    scope: BusinessExecutionScope,
    versionId: string,
    input: { expectedRevision: string; page?: number; pageSize?: number },
  ) {
    const { page, pageSize } = reportPage({ page: input.page, pageSize: input.pageSize });
    return this.execution.execute(this.scope(scope, versionId, true, 'READ'), async (context) => {
      const version = await context.db.resultEligibilityReviewVersion.findUniqueOrThrow({
        where: { id: versionId },
      });
      assertRevision(version.revision, input.expectedRevision);
      const assessed = await this.assess(context, version.caseId);
      const findings: { code: string; message: string }[] = [];
      if (!version.evidence?.trim() || !version.rationale?.trim())
        findings.push({
          code: 'EVIDENCE_REQUIRED',
          message: 'Cần bằng chứng và nhận định thẩm định.',
        });
      if (
        version.assessedReportVersionId !== assessed.match.officialReportVersionId ||
        version.eligibilityBasisDigest !== assessed.eligibility.eligibilityBasisDigest ||
        (version.reviewedSourceBasis as Prisma.JsonObject | null)?.sourceRevision !==
          assessed.sourceRevision
      )
        findings.push({ code: 'BASIS_CHANGED', message: 'Căn cứ đã thay đổi. Cần xem xét lại.' });
      if (
        version.disposition === 'VERIFIED_NO_IMPACT' &&
        (!assessed.eligibility.eligible ||
          assessed.report.findings.some(
            (f) => f.category !== 'REGISTRATION' && f.code !== 'SHIRT_NUMBER_CHANGED',
          ))
      )
        findings.push({
          code: 'ELIGIBILITY_UNRESOLVED',
          message: 'Chưa đủ căn cứ xác nhận không ảnh hưởng.',
        });
      return {
        valid: findings.length === 0,
        items: findings.slice((page - 1) * pageSize, page * pageSize),
        total: findings.length,
        page,
        pageSize,
        contentDigest: await this.contentDigest(context, version),
        currentBasisDigest: assessed.basisDigest,
      };
    });
  }

  async create(
    scope: BusinessExecutionScope,
    caseId: string,
    input: EligibilityProposal,
    key: string,
  ) {
    const intent = Object.freeze({
      ...input,
      evidence: businessText(input.evidence, 'reason'),
      rationale: businessText(input.rationale, 'reason'),
    });
    if (
      !['VERIFIED_NO_IMPACT', 'UC19_REQUIRED', 'UNRESOLVED_OUT_OF_SCOPE'].includes(
        intent.disposition,
      )
    )
      throw invalid();
    return this.execution.executeCritical(
      this.scope(scope, caseId, false, 'PREPARE'),
      async (context) => {
        const cause = await context.db.resultEligibilityReviewCase.findUniqueOrThrow({
          where: { id: caseId },
        });
        return {
          action: 'RESULT_ELIGIBILITY_REVIEW_CREATED',
          key,
          targetId: caseId,
          payload: {
            seasonId: cause.seasonId,
            expectedRevision: intent.expectedCaseRevision,
            contentDigest: resultsDigest(intent),
            ...(intent.reviewedBasisDigest
              ? { reviewedBasisDigest: intent.reviewedBasisDigest }
              : {}),
          },
        };
      },
      async (context) => {
        const assessment = await this.assess(context, caseId);
        const { cause, match, sourceCauseId, sourceRevision, eligibility } = assessment;
        await resolveEffectiveRegulationWithInstant(context, cause.seasonId, this.activation);
        assertRevision(cause.revision, intent.expectedCaseRevision);
        if (
          match.officialReportVersionId !== intent.assessedReportVersionId ||
          (intent.reviewedBasisDigest !== undefined &&
            assessment.basisDigest !== intent.reviewedBasisDigest)
        )
          throw conflict('BASIS_CHANGED');
        const predecessor = await context.db.resultEligibilityReviewVersion.findFirst({
          where: { caseId },
          orderBy: { versionNumber: 'desc' },
        });
        if (
          predecessor
            ? ['DRAFT', 'PENDING'].includes(predecessor.state) ||
              intent.predecessorVersionId !== predecessor.id
            : !!intent.predecessorVersionId
        )
          throw conflict('BASIS_CHANGED');
        if (context.executionActor?.kind !== 'ACCOUNT') throw denied();
        const created = await context.db.resultEligibilityReviewVersion.create({
          data: {
            seasonId: cause.seasonId,
            caseId,
            versionNumber: (predecessor?.versionNumber ?? 0) + 1,
            predecessorVersionId: predecessor?.id ?? null,
            preparedBy: context.executionActor.accountId,
            assessedReportVersionId: intent.assessedReportVersionId,
            disposition: intent.disposition,
            evidence: intent.evidence,
            rationale: intent.rationale,
            reviewedSourceBasis: { schemaVersion: 1, sourceCauseId, sourceRevision },
            eligibilityBasisDigest: eligibility.eligibilityBasisDigest,
          },
        });
        for (const basis of eligibility.registrations)
          await context.db.resultEligibilityReviewRegistrationBasis.create({
            data: { ...basis, reviewVersionId: created.id },
          });
        await context.db.resultEligibilityReviewCase.update({
          where: { id: caseId },
          data: { revision: { increment: 1 }, updatedAt: await context.now() },
        });
        await this.audit.append(context, {
          action: predecessor
            ? 'RESULT_ELIGIBILITY_REVIEW_SUCCESSOR_CREATED'
            : 'RESULT_ELIGIBILITY_REVIEW_CREATED',
          actor: context.executionActor,
          objectKind: 'ResultEligibilityReviewCase',
          objectId: caseId,
          seasonId: cause.seasonId,
          outcome: 'SUCCESS',
          after: {
            ...reviewHistory(created, match.id),
            reviewCaseId: caseId,
            ...(predecessor ? { predecessorVersionId: predecessor.id } : {}),
          },
        });
        await context.recheckAuthority();
        return {
          status: 201,
          data: { id: created.id, revision: created.revision.toString(), relatedId: caseId },
        };
      },
      async (_context, result) => result,
    );
  }

  reviseDraft(
    scope: BusinessExecutionScope,
    versionId: string,
    input: EligibilityProposal & { expectedRevision: string; reviewedContentDigest: string },
  ) {
    const intent = Object.freeze({
      ...input,
      evidence: businessText(input.evidence, 'reason'),
      rationale: businessText(input.rationale, 'reason'),
    });
    if (
      !['VERIFIED_NO_IMPACT', 'UC19_REQUIRED', 'UNRESOLVED_OUT_OF_SCOPE'].includes(
        intent.disposition,
      ) ||
      intent.predecessorVersionId
    )
      throw invalid();
    return this.execution.execute(
      this.scope(scope, versionId, true, 'PREPARE'),
      async (context) => {
        const version = await context.db.resultEligibilityReviewVersion.findUniqueOrThrow({
          where: { id: versionId },
        });
        const assessment = await this.assess(context, version.caseId);
        const { resolvedAt } = await resolveEffectiveRegulationWithInstant(
          context,
          version.seasonId,
          this.activation,
        );
        assertRevision(version.revision, intent.expectedRevision);
        assertRevision(assessment.cause.revision, intent.expectedCaseRevision);
        if (version.state !== 'DRAFT') throw conflict();
        if (
          intent.reviewedContentDigest !== (await this.contentDigest(context, version)) ||
          intent.reviewedBasisDigest !== assessment.basisDigest ||
          intent.assessedReportVersionId !== assessment.match.officialReportVersionId
        )
          throw conflict('BASIS_CHANGED');
        if (context.executionActor?.kind !== 'ACCOUNT') throw denied();
        const updated = await context.db.resultEligibilityReviewVersion.update({
          where: { id: versionId },
          data: {
            assessedReportVersionId: intent.assessedReportVersionId,
            disposition: intent.disposition,
            evidence: intent.evidence,
            rationale: intent.rationale,
            reviewedSourceBasis: {
              schemaVersion: 1,
              sourceCauseId: assessment.sourceCauseId,
              sourceRevision: assessment.sourceRevision,
            },
            eligibilityBasisDigest: assessment.eligibility.eligibilityBasisDigest,
            revision: { increment: 1 },
          },
        });
        await context.db.resultEligibilityReviewRegistrationBasis.deleteMany({
          where: { reviewVersionId: versionId },
        });
        for (const basis of assessment.eligibility.registrations)
          await context.db.resultEligibilityReviewRegistrationBasis.create({
            data: { ...basis, reviewVersionId: versionId },
          });
        await context.db.resultEligibilityReviewVersionEditor.upsert({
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
        await context.db.resultEligibilityReviewCase.update({
          where: { id: version.caseId },
          data: { revision: { increment: 1 }, updatedAt: resolvedAt },
        });
        await this.audit.append(context, {
          action: 'RESULT_ELIGIBILITY_REVIEW_DRAFT_REVISED',
          actor: context.executionActor,
          objectKind: 'ResultEligibilityReviewCase',
          objectId: version.caseId,
          seasonId: version.seasonId,
          outcome: 'SUCCESS',
          before: {
            ...reviewHistory(version, assessment.match.id),
            reviewCaseId: version.caseId,
            contentDigest: intent.reviewedContentDigest,
          },
          after: {
            ...reviewHistory(updated, assessment.match.id),
            reviewCaseId: version.caseId,
            contentDigest: await this.contentDigest(context, updated),
            reviewedBasisDigest: intent.reviewedBasisDigest,
          },
        });
        await context.recheckAuthority();
        return { id: versionId, revision: updated.revision.toString(), state: updated.state };
      },
    );
  }

  submit(scope: BusinessExecutionScope, versionId: string, input: EligibilityReview) {
    const intent = Object.freeze({ ...input });
    return this.execution.execute(
      this.scope(scope, versionId, true, 'PREPARE'),
      async (context) => {
        const version = await context.db.resultEligibilityReviewVersion.findUniqueOrThrow({
          where: { id: versionId },
        });
        const assessment = await this.assess(context, version.caseId);
        await this.check(context, version, assessment, intent, 'DRAFT');
        const { resolvedAt } = await resolveEffectiveRegulationWithInstant(
          context,
          version.seasonId,
          this.activation,
        );
        const updated = await context.db.resultEligibilityReviewVersion.update({
          where: { id: versionId },
          data: { state: 'PENDING', submittedAt: resolvedAt, revision: { increment: 1 } },
        });
        await context.db.resultEligibilityReviewCase.update({
          where: { id: version.caseId },
          data: { revision: { increment: 1 }, updatedAt: resolvedAt },
        });
        const season = await context.db.season.update({
          where: { id: version.seasonId },
          data: { resultReviewRevision: { increment: 1 } },
        });
        await this.audit.append(context, {
          action: 'RESULT_ELIGIBILITY_REVIEW_SUBMITTED',
          actor: context.executionActor!,
          objectKind: 'ResultEligibilityReviewCase',
          objectId: version.caseId,
          seasonId: version.seasonId,
          outcome: 'SUCCESS',
          before: { ...reviewHistory(version, assessment.match.id), reviewCaseId: version.caseId },
          after: {
            ...reviewHistory(updated, assessment.match.id),
            reviewCaseId: version.caseId,
            resultReviewRevision: season.resultReviewRevision.toString(),
            contentDigest: intent.reviewedContentDigest,
            reviewedBasisDigest: intent.reviewedBasisDigest,
          },
        });
        await context.recheckAuthority();
        return { id: versionId, revision: updated.revision.toString(), state: updated.state };
      },
    );
  }

  process(
    scope: BusinessExecutionScope,
    versionId: string,
    action: 'return' | 'reject' | 'withdraw',
    input: ReportProcessing,
  ) {
    const intent = Object.freeze({ ...input, reason: businessText(input.reason, 'reason') });
    const transitions = {
      return: { state: 'RETURNED', audit: 'RESULT_ELIGIBILITY_REVIEW_RETURNED' },
      reject: { state: 'REJECTED', audit: 'RESULT_ELIGIBILITY_REVIEW_REJECTED' },
      withdraw: { state: 'WITHDRAWN', audit: 'RESULT_ELIGIBILITY_REVIEW_WITHDRAWN' },
    } as const;
    if (!Object.hasOwn(transitions, action)) throw invalid();
    return this.execution.execute(
      this.scope(scope, versionId, true, action === 'withdraw' ? 'PREPARE' : 'DECIDE'),
      async (context) => {
        const version = await context.db.resultEligibilityReviewVersion.findUniqueOrThrow({
          where: { id: versionId },
        });
        const cause = await context.db.resultEligibilityReviewCase.findUniqueOrThrow({
          where: { id: version.caseId },
        });
        assertRevision(version.revision, intent.expectedRevision);
        assertRevision(cause.revision, intent.expectedCaseRevision);
        if (version.state !== 'PENDING' || intent.submittedVersionId !== versionId)
          throw conflict();
        if (context.executionActor?.kind !== 'ACCOUNT') throw denied();
        const accountId = context.executionActor.accountId;
        if (
          action === 'withdraw'
            ? version.preparedBy !== accountId
            : version.preparedBy === accountId ||
              !!(await context.db.resultEligibilityReviewVersionEditor.count({
                where: { versionId, accountId },
              }))
        )
          throw denied();
        const { resolvedAt } = await resolveEffectiveRegulationWithInstant(
          context,
          version.seasonId,
          this.activation,
        );
        const transition = transitions[action];
        const updated = await context.db.resultEligibilityReviewVersion.update({
          where: { id: versionId },
          data: {
            state: transition.state,
            decidedBy: accountId,
            decidedAt: resolvedAt,
            decisionReason: intent.reason,
            revision: { increment: 1 },
          },
        });
        await context.db.resultEligibilityReviewCase.update({
          where: { id: version.caseId },
          data: { revision: { increment: 1 }, updatedAt: resolvedAt },
        });
        const season = await context.db.season.update({
          where: { id: version.seasonId },
          data: { resultReviewRevision: { increment: 1 } },
        });
        await this.audit.append(context, {
          action: transition.audit,
          actor: context.executionActor,
          objectKind: 'ResultEligibilityReviewCase',
          objectId: version.caseId,
          seasonId: version.seasonId,
          outcome: 'SUCCESS',
          reason: intent.reason,
          before: { ...reviewHistory(version, cause.matchId), reviewCaseId: cause.id },
          after: {
            ...reviewHistory(updated, cause.matchId),
            reviewCaseId: cause.id,
            resultReviewRevision: season.resultReviewRevision.toString(),
          },
        });
        await context.recheckAuthority();
        return { id: versionId, revision: updated.revision.toString(), state: updated.state };
      },
    );
  }

  decide(
    scope: BusinessExecutionScope,
    versionId: string,
    input: EligibilityReview & { submittedVersionId: string; disposition?: EligibilityDisposition },
    key: string,
  ) {
    const intent = Object.freeze({ ...input });
    return this.execution.executeCritical(
      this.scope(scope, versionId, true, 'DECIDE'),
      async (context) => {
        const version = await context.db.resultEligibilityReviewVersion.findUniqueOrThrow({
          where: { id: versionId },
        });
        return {
          action: 'RESULT_ELIGIBILITY_REVIEW_DECIDED',
          key,
          targetId: versionId,
          payload: {
            seasonId: version.seasonId,
            submittedVersionId: intent.submittedVersionId,
            expectedRevision: intent.expectedRevision,
            expectedCaseRevision: intent.expectedCaseRevision,
            contentDigest: intent.reviewedContentDigest,
            reviewedBasisDigest: intent.reviewedBasisDigest ?? '',
            disposition: version.disposition ?? '',
          },
        };
      },
      async (context) => {
        const version = await context.db.resultEligibilityReviewVersion.findUniqueOrThrow({
          where: { id: versionId },
        });
        const assessment = await this.assess(context, version.caseId);
        await this.check(context, version, assessment, intent, 'PENDING');
        if (
          version.id !== intent.submittedVersionId ||
          (intent.disposition !== undefined && version.disposition !== intent.disposition)
        )
          throw conflict('BASIS_CHANGED');
        if (context.executionActor?.kind !== 'ACCOUNT') throw denied();
        const accountId = context.executionActor.accountId;
        if (
          version.preparedBy === accountId ||
          (await context.db.resultEligibilityReviewVersionEditor.count({
            where: { versionId, accountId },
          }))
        )
          throw denied();
        const { resolvedAt } = await resolveEffectiveRegulationWithInstant(
          context,
          version.seasonId,
          this.activation,
        );
        const updated = await context.db.resultEligibilityReviewVersion.update({
          where: { id: versionId },
          data: {
            state: 'APPROVED',
            decidedAt: resolvedAt,
            decidedBy: accountId,
            revision: { increment: 1 },
          },
        });
        await context.db.resultEligibilityReviewCase.update({
          where: { id: version.caseId },
          data: {
            currentDecisionVersionId: versionId,
            revision: { increment: 1 },
            updatedAt: resolvedAt,
          },
        });
        if (version.disposition === 'VERIFIED_NO_IMPACT')
          await this.summaries.release(context, version.caseId, versionId);
        else
          await this.summaries.open(context, [{ id: version.caseId, seasonId: version.seasonId }]);
        const season = await context.db.season.update({
          where: { id: version.seasonId },
          data: { resultReviewRevision: { increment: 1 } },
        });
        await this.audit.append(context, {
          action: 'RESULT_ELIGIBILITY_REVIEW_DECIDED',
          actor: context.executionActor,
          objectKind: 'ResultEligibilityReviewCase',
          objectId: version.caseId,
          seasonId: version.seasonId,
          outcome: 'SUCCESS',
          before: { ...reviewHistory(version, assessment.match.id), reviewCaseId: version.caseId },
          after: {
            ...reviewHistory(updated, assessment.match.id),
            reviewCaseId: version.caseId,
            disposition: version.disposition ?? '',
            resultReviewRevision: season.resultReviewRevision.toString(),
          },
        });
        await context.recheckAuthority();
        return {
          status: 200,
          data: { id: versionId, revision: updated.revision.toString(), relatedId: version.caseId },
        };
      },
      async (_context, result) => result,
    );
  }

  private async source(db: Prisma.TransactionClient, caseId: string) {
    const cause = await db.resultEligibilityReviewCase.findUniqueOrThrow({ where: { id: caseId } });
    const match = await db.match.findUniqueOrThrow({ where: { id: cause.matchId } });
    if (cause.playerMasterCorrectionBasisId) {
      const basis = await db.playerMasterCorrectionBasis.findUniqueOrThrow({
        where: { id: cause.playerMasterCorrectionBasisId },
      });
      const player = await db.player.findUniqueOrThrow({ where: { id: basis.playerId } });
      return {
        cause,
        match,
        playerId: player.id,
        sourceCauseId: basis.id,
        sourceRevision: player.eligibilityRevision.toString(),
      };
    }
    const correction = await db.registrationCorrectionVersion.findUniqueOrThrow({
      where: { id: cause.registrationCorrectionVersionId! },
      include: { proposedVersion: true },
    });
    const registration = await db.playerRegistration.findUniqueOrThrow({
      where: { id: correction.registrationId },
    });
    return {
      cause,
      match,
      playerId: registration.playerId,
      sourceCauseId: correction.id,
      sourceRevision: correction.proposedVersion.revision.toString(),
    };
  }

  private async assess(context: TransactionContext, caseId: string) {
    const source = await this.source(context.db, caseId);
    if (!source.match.officialReportVersionId) throw conflict('BASIS_CHANGED');
    const eligibility = await assessRecordedRegistration(
      context,
      source.match.officialReportVersionId,
      source.playerId,
    );
    const report = await assessReport(context, source.match.officialReportVersionId);
    return {
      ...source,
      eligibility,
      report,
      basisDigest: resultsDigest([
        source.cause.id,
        source.match,
        source.sourceCauseId,
        source.sourceRevision,
        eligibility.basis,
      ]),
    };
  }

  private async contentDigest(
    context: TransactionContext,
    version: ResultEligibilityReviewVersion,
  ) {
    const registrations = await context.db.resultEligibilityReviewRegistrationBasis.findMany({
      where: { reviewVersionId: version.id },
      orderBy: { registrationVersionId: 'asc' },
    });
    return resultsDigest([version, registrations]);
  }

  private async check(
    context: TransactionContext,
    version: ResultEligibilityReviewVersion,
    assessment: Awaited<ReturnType<EligibilityReviewsService['assess']>>,
    intent: EligibilityReview,
    state: 'DRAFT' | 'PENDING',
  ) {
    assertRevision(version.revision, intent.expectedRevision);
    assertRevision(assessment.cause.revision, intent.expectedCaseRevision);
    if (version.state !== state || !version.evidence || !version.rationale) throw conflict();
    const source = version.reviewedSourceBasis as Prisma.JsonObject | null;
    const registrations = await context.db.resultEligibilityReviewRegistrationBasis.findMany({
      where: { reviewVersionId: version.id },
    });
    const actualIds = registrations.map((row) => row.registrationVersionId).sort();
    const currentIds = assessment.eligibility.registrations
      .map((row) => row.registrationVersionId)
      .sort();
    if (
      version.assessedReportVersionId !== assessment.match.officialReportVersionId ||
      source?.sourceCauseId !== assessment.sourceCauseId ||
      source?.sourceRevision !== assessment.sourceRevision ||
      version.eligibilityBasisDigest !== assessment.eligibility.eligibilityBasisDigest ||
      JSON.stringify(actualIds) !== JSON.stringify(currentIds) ||
      intent.reviewedContentDigest !== (await this.contentDigest(context, version)) ||
      intent.reviewedBasisDigest !== assessment.basisDigest
    )
      throw conflict('BASIS_CHANGED');
    if (
      version.disposition === 'VERIFIED_NO_IMPACT' &&
      (!assessment.eligibility.eligible ||
        assessment.report.findings.some(
          (row) => row.category !== 'REGISTRATION' && row.code !== 'SHIRT_NUMBER_CHANGED',
        ))
    )
      throw invalid('Chưa đủ căn cứ xác nhận không ảnh hưởng tư cách thi đấu.');
  }

  private scope(
    scope: BusinessExecutionScope,
    id: string,
    versionTarget: boolean,
    access: 'READ' | 'PREPARE' | 'DECIDE',
  ): BusinessExecutionScope {
    scope = snapshotBusinessScope(scope);
    const target = async (db: Prisma.TransactionClient) => {
      const version = versionTarget
        ? await db.resultEligibilityReviewVersion.findUnique({ where: { id } })
        : null;
      const cause = await db.resultEligibilityReviewCase.findUnique({
        where: { id: versionTarget ? (version?.caseId ?? id) : id },
      });
      return { version, cause: versionTarget && !version ? null : cause };
    };
    return {
      ...scope,
      discover: async (db) => {
        const { version, cause } = await target(db);
        if (!cause) return [...((await scope.discover?.(db)) ?? [])];
        const source = await this.source(db, cause.id);
        const summaries = await db.seasonSummaryCase.findMany({
          where: { seasonId: cause.seasonId },
        });
        const players = source.match.officialReportVersionId
          ? await db.appearance.findMany({
              where: { reportVersionId: source.match.officialReportVersionId },
              select: { playerId: true },
            })
          : [];
        const registryLocks = [];
        for (const playerId of new Set([source.playerId, ...players.map((row) => row.playerId)])) {
          registryLocks.push(
            ...(source.match.officialReportVersionId
              ? await discoverRecordedRegistration(
                  db,
                  source.match.officialReportVersionId,
                  playerId,
                )
              : [{ kind: 'player' as const, key: playerId, mode: 'shared' as const }]),
          );
        }
        return [
          ...((await scope.discover?.(db)) ?? []),
          { kind: 'season', key: cause.seasonId, mode: access === 'READ' ? 'shared' : 'exclusive' },
          ...(access === 'READ' ? [] : await this.activation.discoverWaiting(db, cause.seasonId)),
          ...registryLocks,
          ...(await discoverImpactReviewLocks(db, cause.seasonId)),
          ...summaries.flatMap((row) => [
            {
              kind: 'seasonSummaryCase' as const,
              key: row.id,
              mode: access === 'READ' ? ('shared' as const) : ('exclusive' as const),
            },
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
          { kind: 'match', key: cause.matchId, mode: 'shared' },
          {
            kind: 'resultEligibilityReviewCase',
            key: cause.id,
            mode: access === 'READ' ? 'shared' : 'exclusive',
          },
          ...(version
            ? [
                {
                  kind: 'resultEligibilityReviewVersion' as const,
                  key: version.id,
                  mode: access === 'READ' ? ('shared' as const) : ('exclusive' as const),
                },
              ]
            : []),
        ];
      },
      authority: async (context, now) => {
        await scope.authority(context, now);
        const { cause } = await target(context.db);
        if (!cause || scope.principal.kind !== 'session') throw missing();
        const roles =
          access === 'READ'
            ? ['RESULTS_OFFICER', 'SEASON_MANAGER']
            : access === 'DECIDE'
              ? ['SEASON_MANAGER']
              : ['RESULTS_OFFICER'];
        if (!(await hasSeasonRole(context.db, scope.principal.accountId, roles, cause.seasonId)))
          throw access === 'READ' ? missing() : denied();
      },
    };
  }
}

function reviewHistory(version: ResultEligibilityReviewVersion, matchId: string) {
  return {
    matchId,
    versionId: version.id,
    revision: version.revision.toString(),
    state: version.state,
  };
}
