import type { Prisma, ResultEligibilityReviewCase } from '../generated/prisma/client';
import type { LockResource, TransactionContext } from '../platform/transaction-context';
import { AuditWriterService } from '../audit/audit-writer.service';
import { conflict } from '../identity-access/accounts.dto';
import { SummaryEligibilityService } from '../statistics-reporting/summary-eligibility.service';
import { requireCurrentPlayerCorrection } from '../registry-registration/player-correction-provenance';
import {
  assessRecordedRegistration,
  registrationReviewFootprint,
} from '../registry-registration/registration-results-eligibility';
import { discoverImpactReviewLocks } from './results-dependency-facts';

/** Registry supplies genuine source changes; Results retains their independent causes. */
export class ResultImpactService {
  constructor(
    private readonly audit: AuditWriterService,
    private readonly summaries: SummaryEligibilityService,
  ) {}

  async officialChanged(
    context: TransactionContext,
    matchId: string,
    previousOfficialReportVersionId: string | null,
    currentOfficialReportVersionId: string,
  ) {
    if (context.executionActor?.kind !== 'ACCOUNT')
      throw new Error('Official recognition requires an account actor.');
    const causes = await context.db.resultEligibilityReviewCase.findMany({
      where: { matchId },
      orderBy: { id: 'asc' },
    });
    if (!causes.length) return;
    context.assertLockCoverage(
      causes.map((row) => ({
        kind: 'resultEligibilityReviewCase',
        key: row.id,
        mode: 'exclusive',
      })),
    );
    await this.summaries.open(context, causes);
    const season = await context.db.season.update({
      where: { id: causes[0].seasonId },
      data: { resultReviewRevision: { increment: 1 } },
    });
    for (const cause of causes) {
      const changed = await context.db.resultEligibilityReviewCase.update({
        where: { id: cause.id },
        data: { revision: { increment: 1 }, updatedAt: await context.now() },
      });
      await this.audit.append(context, {
        action: 'RESULT_ELIGIBILITY_BASELINE_CHANGED',
        actor: context.executionActor,
        objectKind: 'ResultEligibilityReviewCase',
        objectId: cause.id,
        seasonId: cause.seasonId,
        outcome: 'SUCCESS',
        before: {
          matchId,
          reviewCaseId: cause.id,
          affectedReportVersionId: cause.affectedReportVersionId,
          revision: cause.revision.toString(),
          ...(previousOfficialReportVersionId
            ? { currentOfficialReportVersionId: previousOfficialReportVersionId }
            : {}),
        },
        after: {
          matchId,
          reviewCaseId: cause.id,
          affectedReportVersionId: cause.affectedReportVersionId,
          revision: changed.revision.toString(),
          currentOfficialReportVersionId,
          resultReviewRevision: season.resultReviewRevision.toString(),
        },
      });
    }
  }

  private affectedPlayerReports(db: Prisma.TransactionClient, playerId: string) {
    return db.matchReportVersion.findMany({
      where: { state: 'CONFIRMED', matchs: { some: {} }, appearances: { some: { playerId } } },
      select: { id: true, seasonId: true, matchId: true },
      orderBy: [{ seasonId: 'asc' }, { id: 'asc' }],
    });
  }

  private playerCauses(db: Prisma.TransactionClient, playerId: string) {
    return db.resultEligibilityReviewCase.findMany({
      where: {
        OR: [
          { playerMasterCorrectionBasis: { playerId } },
          { registrationCorrectionVersion: { correctionCase: { registration: { playerId } } } },
        ],
      },
      orderBy: [{ seasonId: 'asc' }, { id: 'asc' }],
    });
  }

  async discoverPlayer(db: Prisma.TransactionClient, playerId: string): Promise<LockResource[]> {
    const reports = await this.affectedPlayerReports(db, playerId);
    const causes = await this.playerCauses(db, playerId);
    const seasonIds = [...new Set([...reports, ...causes].map((row) => row.seasonId))].sort();
    const summaries = await db.seasonSummaryCase.findMany({
      where: { seasonId: { in: seasonIds } },
    });
    return [
      ...seasonIds.map((key) => ({ kind: 'season' as const, key, mode: 'exclusive' as const })),
      ...reports.map((row) => ({
        kind: 'matchReportVersion' as const,
        key: row.id,
        mode: 'shared' as const,
      })),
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
    ];
  }

  async discoverRegistration(
    db: Prisma.TransactionClient,
    registrationId: string,
    additionalSeasonIds: readonly string[] = [],
  ): Promise<LockResource[]> {
    const registration = await db.playerRegistration.findUnique({
      where: { id: registrationId },
      select: { playerId: true },
    });
    if (!registration) return [];
    const causes = await this.registrationReviewCauses(db, registrationId, additionalSeasonIds);
    const locks = await this.discoverPlayer(db, registration.playerId);
    for (const seasonId of new Set(causes.map((row) => row.seasonId))) {
      locks.push(...(await discoverImpactReviewLocks(db, seasonId)));
      const summaries = await db.seasonSummaryCase.findMany({ where: { seasonId } });
      locks.push({ kind: 'season', key: seasonId, mode: 'exclusive' });
      locks.push(
        ...causes
          .filter((row) => row.seasonId === seasonId)
          .map((row) => ({
            kind: 'resultEligibilityReviewCase' as const,
            key: row.id,
            mode: 'exclusive' as const,
          })),
      );
      locks.push(
        ...summaries.map((row) => ({
          kind: 'seasonSummaryCase' as const,
          key: row.id,
          mode: 'exclusive' as const,
        })),
      );
    }
    return locks;
  }

  private async registrationReviewCauses(
    db: Prisma.TransactionClient,
    registrationId: string,
    additionalSeasonIds: readonly string[] = [],
  ) {
    const footprint = await registrationReviewFootprint(db, registrationId, additionalSeasonIds);
    const causes = [
      ...(await this.playerCauses(db, footprint.playerId)),
      ...(await db.resultEligibilityReviewCase.findMany({
        where: { seasonId: { in: footprint.seasonIds } },
      })),
    ];
    return [...new Map(causes.map((row) => [row.id, row])).values()].sort((a, b) =>
      a.id < b.id ? -1 : a.id > b.id ? 1 : 0,
    );
  }

  private async registryBasis(context: TransactionContext, cause: ResultEligibilityReviewCase) {
    const match = await context.db.match.findUniqueOrThrow({ where: { id: cause.matchId } });
    if (!match.officialReportVersionId) return null;
    const playerId = cause.playerMasterCorrectionBasisId
      ? (
          await context.db.playerMasterCorrectionBasis.findUniqueOrThrow({
            where: { id: cause.playerMasterCorrectionBasisId },
          })
        ).playerId
      : (
          await context.db.registrationCorrectionVersion.findUniqueOrThrow({
            where: { id: cause.registrationCorrectionVersionId! },
            include: { correctionCase: { include: { registration: true } } },
          })
        ).correctionCase.registration.playerId;
    return (await assessRecordedRegistration(context, match.officialReportVersionId, playerId))
      .eligibilityBasisDigest;
  }

  /** Coordinate direct and quota/competition dependencies around an owning Registry mutation. */
  async coordinateRegistration<T>(
    context: TransactionContext,
    registrationId: string,
    write: () => Promise<T>,
    additionalSeasonIds: readonly string[] = [],
  ): Promise<T> {
    context.assertLockCoverage(
      await this.discoverRegistration(context.db, registrationId, additionalSeasonIds),
    );
    const before = [];
    for (const cause of await this.registrationReviewCauses(
      context.db,
      registrationId,
      additionalSeasonIds,
    ))
      before.push({ cause, digest: await this.registryBasis(context, cause) });
    const result = await write();
    const changed = [];
    for (const previous of before) {
      const current = await context.db.resultEligibilityReviewCase.findUniqueOrThrow({
        where: { id: previous.cause.id },
      });
      // Direct correction coordination already published this case in the same transaction.
      if (
        current.revision === previous.cause.revision &&
        previous.digest !== (await this.registryBasis(context, current))
      )
        changed.push(current);
    }
    await this.publishCauses(context, changed, []);
    await context.recheckAuthority();
    return result;
  }

  async registrationCorrected(context: TransactionContext, correctionVersionId: string) {
    if (context.executionActor?.kind !== 'ACCOUNT')
      throw new Error('A source correction needs its Registry account actor.');
    const correction = await context.db.registrationCorrectionVersion.findUniqueOrThrow({
      where: { id: correctionVersionId },
    });
    const registration = await context.db.playerRegistration.findUniqueOrThrow({
      where: { id: correction.registrationId },
    });
    if (
      correction.state !== 'APPROVED' ||
      registration.currentValidatedVersionId !== correction.proposedVersionId
    )
      throw conflict('BASIS_CHANGED');
    context.assertLockCoverage(await this.discoverRegistration(context.db, registration.id));
    const reports = await context.db.matchReportVersion.findMany({
      where: {
        state: 'CONFIRMED',
        matchs: { some: {} },
        seasonId: registration.seasonId,
        appearances: {
          some: {
            registrationCaseId: registration.id,
            playerId: registration.playerId,
            clubId: registration.clubId,
          },
        },
      },
      orderBy: { id: 'asc' },
    });
    const created = [];
    for (const report of reports) {
      const existing = await context.db.resultEligibilityReviewCase.findFirst({
        where: {
          matchId: report.matchId,
          affectedReportVersionId: report.id,
          registrationCorrectionVersionId: correction.id,
        },
      });
      if (!existing)
        created.push(
          await context.db.resultEligibilityReviewCase.create({
            data: {
              seasonId: report.seasonId,
              matchId: report.matchId,
              affectedReportVersionId: report.id,
              registrationCorrectionVersionId: correction.id,
            },
          }),
        );
    }
    // Existing causes are published by coordinateRegistration only when their
    // before/after eligibility basis changes. A separate season's descriptive
    // correction must not reopen an unchanged, independently released hold.
    await this.publishCauses(
      context,
      created,
      created.map((row) => row.id),
      correction.reason ?? undefined,
    );
  }

  async playerCorrected(context: TransactionContext, basisId: string) {
    if (context.executionActor?.kind !== 'ACCOUNT')
      throw new Error('A source correction needs its Registry account actor.');
    const basis = await requireCurrentPlayerCorrection(context, basisId);
    context.assertLockCoverage(await this.discoverPlayer(context.db, basis.playerId));
    const reports = await this.affectedPlayerReports(context.db, basis.playerId);
    const created: {
      id: string;
      seasonId: string;
      matchId: string;
      affectedReportVersionId: string;
    }[] = [];
    for (const report of reports) {
      const existing = await context.db.resultEligibilityReviewCase.findFirst({
        where: {
          matchId: report.matchId,
          affectedReportVersionId: report.id,
          playerMasterCorrectionBasisId: basis.id,
        },
      });
      if (!existing)
        created.push(
          await context.db.resultEligibilityReviewCase.create({
            data: {
              seasonId: report.seasonId,
              matchId: report.matchId,
              affectedReportVersionId: report.id,
              playerMasterCorrectionBasisId: basis.id,
            },
          }),
        );
    }
    await this.publishSourceChange(
      context,
      basis.playerId,
      created.map((row) => row.id),
      basis.correctionReason,
    );
  }

  /** A current revision change stales existing proofs without fabricating a new correction cause. */
  async playerUpdated(context: TransactionContext, playerId: string) {
    context.assertLockCoverage(await this.discoverPlayer(context.db, playerId));
    await this.publishSourceChange(context, playerId, []);
  }

  private async publishSourceChange(
    context: TransactionContext,
    playerId: string,
    createdIds: string[],
    reason?: string,
  ) {
    const causes = await this.playerCauses(context.db, playerId);
    await this.publishCauses(context, causes, createdIds, reason);
  }

  private async publishCauses(
    context: TransactionContext,
    causes: ResultEligibilityReviewCase[],
    createdIds: string[],
    reason?: string,
  ) {
    await this.summaries.open(context, causes);
    for (const seasonId of new Set(causes.map((row) => row.seasonId))) {
      const season = await context.db.season.update({
        where: { id: seasonId },
        data: { resultReviewRevision: { increment: 1 } },
      });
      for (const cause of causes.filter((row) => row.seasonId === seasonId)) {
        const created = createdIds.includes(cause.id);
        const changed = created
          ? cause
          : await context.db.resultEligibilityReviewCase.update({
              where: { id: cause.id },
              data: { revision: { increment: 1 }, updatedAt: await context.now() },
            });
        await this.audit.append(context, {
          action: created ? 'RESULT_ELIGIBILITY_CAUSE_OPENED' : 'RESULT_ELIGIBILITY_SOURCE_CHANGED',
          actor: context.executionActor!,
          objectKind: 'ResultEligibilityReviewCase',
          objectId: cause.id,
          seasonId,
          outcome: 'SUCCESS',
          reason,
          after: {
            matchId: cause.matchId,
            reviewCaseId: cause.id,
            affectedReportVersionId: cause.affectedReportVersionId,
            sourceCauseId: (cause.playerMasterCorrectionBasisId ??
              cause.registrationCorrectionVersionId)!,
            ...(!created ? { revision: changed.revision.toString() } : {}),
            resultReviewRevision: season.resultReviewRevision.toString(),
          },
        });
      }
    }
  }
}
