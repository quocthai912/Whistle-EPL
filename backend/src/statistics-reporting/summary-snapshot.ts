import { businessText } from '../identity-access/accounts.dto';
import type { SeasonSummarySourceSnapshot } from '../season-regulations/season-dependencies.port';
import {
  ABSENT_LABEL,
  SUMMARY_SNAPSHOT_SCHEMA_VERSION,
  compareUtf8Bytes,
  isValidStoredReportDate,
  parseSummarySnapshot,
  type SeasonSummarySnapshot,
  type SummaryAward,
  type SummaryBasis,
  type SummaryClubRef,
  type SummaryContent,
  type SummaryPodiumSlot,
  type SummaryRecipient,
  type SummaryRecipientContext,
  type SummaryRelegatedRow,
  type SummaryVersionBasis,
} from '../season-regulations/summary-snapshot-schema';

export {
  ABSENT_LABEL,
  SUMMARY_SNAPSHOT_SCHEMA_VERSION,
  compareUtf8Bytes,
  isValidStoredReportDate,
  parseSummarySnapshot,
  type SeasonSummarySnapshot,
  type SummaryAward,
  type SummaryBasis,
  type SummaryClubRef,
  type SummaryContent,
  type SummaryPodiumSlot,
  type SummaryRecipient,
  type SummaryRecipientContext,
  type SummaryRelegatedRow,
  type SummaryVersionBasis,
};

const UUID4 = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

export type SummaryStandingInput = Readonly<{
  clubId: string;
  name: string;
  rank: number;
  goalsFor: number;
  goalsAgainst: number;
}>;

export type SummaryAwardInput = Readonly<{
  value: number | null;
  recipients: readonly SummaryRecipient[];
}>;

export type BuildSummarySnapshotInput = Readonly<{
  seasonName: string;
  basis: SummaryBasis;
  completeRegularSeason: boolean;
  unresolvedTieCount: number;
  relegationCount: number;
  standings: readonly SummaryStandingInput[];
  topScorers: SummaryAwardInput;
  goldenGloves: SummaryAwardInput;
  totalCompetitionGoals: number;
}>;

export type SummaryDraftMetadataInput = Readonly<{
  reportDate: unknown;
  basisStatisticsRevision: unknown;
  sourceSnapshot: unknown;
  predecessorVersionId: unknown;
  reason: unknown;
}>;

const podiumLabels: Readonly<Record<1 | 2 | 3, 'Vô địch' | 'Á quân' | 'Hạng ba'>> = {
  1: 'Vô địch',
  2: 'Á quân',
  3: 'Hạng ba',
};

const isUuid = (v: unknown): v is string => typeof v === 'string' && UUID4.test(v);
const isNonEmptyString = (v: unknown): v is string => typeof v === 'string' && v.trim().length > 0;
const isNonNegInt = (v: unknown): v is number => Number.isSafeInteger(v) && (v as number) >= 0;

function normalizeUuidSet(ids: readonly string[], label: string): string[] {
  const normalized = ids.map((id) => {
    if (!isUuid(id)) throw new Error(`Invalid UUID in ${label}.`);
    return id.toLowerCase();
  });
  return [...new Set(normalized)].sort(compareUtf8Bytes);
}

function normalizeIsoDate(value: unknown): string {
  if (typeof value !== 'string' || !ISO_DATE.test(value)) {
    throw new Error('Invalid ISO reportDate.');
  }
  const [y, m, d] = value.split('-').map(Number);
  const parsed = new Date(Date.UTC(y, m - 1, d));
  if (
    parsed.getUTCFullYear() !== y ||
    parsed.getUTCMonth() !== m - 1 ||
    parsed.getUTCDate() !== d
  ) {
    throw new Error('Invalid calendar reportDate.');
  }
  return value;
}

function normalizeAward(input: SummaryAwardInput): SummaryAward {
  if (input.value === null || input.value === 0 || !input.recipients.length) {
    if (input.value !== null && input.value !== 0) {
      throw new Error('Positive award value requires at least one recipient.');
    }
    if (input.recipients.length > 0) {
      throw new Error('Zero or absent award cannot list recipients.');
    }
    return { value: null, recipients: [], absenceLabel: ABSENT_LABEL };
  }
  if (!Number.isSafeInteger(input.value) || input.value <= 0) {
    throw new Error('Award value must be a positive integer.');
  }
  const recipients = [...input.recipients]
    .map((r) => {
      if (!isUuid(r.playerId)) throw new Error('Invalid recipient playerId.');
      const seen = new Set<string>();
      const contexts: SummaryRecipientContext[] = [];
      for (const ctx of r.contexts) {
        if (!isNonEmptyString(ctx.name) || !isNonEmptyString(ctx.club)) continue;
        const key = JSON.stringify([ctx.club, ctx.name]);
        if (seen.has(key)) continue;
        seen.add(key);
        contexts.push({ name: ctx.name, club: ctx.club });
      }
      contexts.sort((a, b) => compareUtf8Bytes(a.club, b.club) || compareUtf8Bytes(a.name, b.name));
      if (!contexts.length) {
        throw new Error('Recipient requires at least one official name and club context.');
      }
      return { playerId: r.playerId.toLowerCase(), contexts };
    })
    .sort((a, b) => compareUtf8Bytes(a.playerId, b.playerId));
  return { value: input.value, recipients, absenceLabel: null };
}

/** Builds a strict, immutable BM5.3 snapshot from verified server-derived facts. */
export function buildSummarySnapshot(input: BuildSummarySnapshotInput): SeasonSummarySnapshot {
  if (!input.completeRegularSeason) {
    throw new Error('Cannot build summary snapshot before regular season is complete.');
  }
  if (input.unresolvedTieCount > 0) {
    throw new Error('Cannot build summary snapshot with unresolved consequential ties.');
  }
  if (!isNonEmptyString(input.seasonName)) {
    throw new Error('Summary snapshot requires seasonName.');
  }
  if (!input.standings.length) {
    throw new Error('Summary snapshot requires at least one standing row.');
  }
  if (!isNonNegInt(input.relegationCount) || input.relegationCount >= input.standings.length) {
    throw new Error('Invalid relegationCount for summary snapshot.');
  }
  if (!isUuid(input.basis.regulationVersionId)) {
    throw new Error('Summary snapshot requires regulationVersionId.');
  }
  const totalFor = input.standings.reduce((acc, row) => acc + row.goalsFor, 0);
  const totalAgainst = input.standings.reduce((acc, row) => acc + row.goalsAgainst, 0);
  if (
    !isNonNegInt(input.totalCompetitionGoals) ||
    totalFor !== input.totalCompetitionGoals ||
    totalAgainst !== input.totalCompetitionGoals
  ) {
    throw new Error('Competition total goals disagrees with standings totals.');
  }

  // Preserve the engine's club-code display order within equal ranks.
  const orderedStandings = [...input.standings].sort((a, b) => a.rank - b.rank);
  if (input.relegationCount > 0) {
    const cutoff = orderedStandings.length - input.relegationCount;
    if (orderedStandings[cutoff].rank <= orderedStandings[cutoff - 1].rank) {
      throw new Error('Unresolved relegation boundary tie.');
    }
  }
  const podium: SummaryPodiumSlot[] = ([1, 2, 3] as const).map((position) => {
    const clubs = orderedStandings
      .filter((row) => row.rank === position)
      .map((row) => {
        if (!isUuid(row.clubId) || !isNonEmptyString(row.name)) {
          throw new Error('Invalid club fact in podium.');
        }
        return { clubId: row.clubId.toLowerCase(), name: row.name };
      });
    return {
      position,
      label: podiumLabels[position],
      clubs,
      absenceLabel: clubs.length ? null : ABSENT_LABEL,
    };
  });

  const relegated: SummaryRelegatedRow[] =
    input.relegationCount === 0
      ? []
      : orderedStandings.slice(orderedStandings.length - input.relegationCount).map((row, idx) => ({
          no: idx + 1,
          rank: row.rank,
          clubId: row.clubId.toLowerCase(),
          name: row.name,
        }));

  const snapshot: SeasonSummarySnapshot = {
    basis: {
      regulationVersionId: input.basis.regulationVersionId.toLowerCase(),
      officialReportVersionIds: normalizeUuidSet(
        input.basis.officialReportVersionIds,
        'officialReportVersionIds',
      ),
      rankingResolutionVersionIds: normalizeUuidSet(
        input.basis.rankingResolutionVersionIds,
        'rankingResolutionVersionIds',
      ),
    },
    content: {
      schemaVersion: SUMMARY_SNAPSHOT_SCHEMA_VERSION,
      seasonName: input.seasonName,
      podium,
      relegated,
      relegatedAbsence: relegated.length ? null : ABSENT_LABEL,
      topScorer: normalizeAward(input.topScorers),
      goldenGlove: normalizeAward(input.goldenGloves),
      totalCompetitionGoals: input.totalCompetitionGoals,
    },
  };
  return readSummarySnapshot(snapshot);
}

function equalSortedIds(a: readonly string[], b: readonly string[]): boolean {
  if (a.length !== b.length) return false;
  const left = [...a].map((id) => id.toLowerCase()).sort(compareUtf8Bytes);
  const right = [...b].map((id) => id.toLowerCase()).sort(compareUtf8Bytes);
  return left.every((id, i) => id === right[i]);
}

export function readSummarySnapshot(value: unknown): SeasonSummarySnapshot {
  const parsed = parseSummarySnapshot(value);
  if (!parsed) throw new Error('Invalid season summary snapshot.');
  return parsed;
}

export function toDependencySourceSnapshot(
  snapshot: SeasonSummarySnapshot,
): SeasonSummarySourceSnapshot {
  return snapshot as unknown as SeasonSummarySourceSnapshot;
}

export function sameSummaryBasis(
  stored: SummaryVersionBasis,
  current: SummaryVersionBasis,
): boolean {
  return (
    stored.regulationVersionId.toLowerCase() === current.regulationVersionId.toLowerCase() &&
    stored.basisStatisticsRevision === current.basisStatisticsRevision &&
    equalSortedIds(stored.officialReportVersionIds, current.officialReportVersionIds) &&
    equalSortedIds(stored.rankingResolutionVersionIds, current.rankingResolutionVersionIds)
  );
}

/** Unified strict validation for all official summary snapshot uses. */
export function isValidStoredSummarySnapshot(value: unknown): value is SeasonSummarySnapshot {
  return parseSummarySnapshot(value) !== null;
}

/** Evaluates whether a stored confirmed summary still matches exact live effective basis IDs. */
export function matchesEffectiveSummaryBasis(params: {
  snapshot: unknown;
  reportDate?: Date | string | null;
  basisStatisticsRevision: bigint | null;
  currentStatisticsRevision: bigint;
  expectedRegulationVersionId: string | null;
  officialReportVersionIds: readonly (string | null | undefined)[];
  rankingCases: readonly { reviewStatus: string; currentApprovedVersionId: string | null }[];
}): boolean {
  const parsed = parseSummarySnapshot(params.snapshot);
  if (!parsed) return false;
  if (params.reportDate !== undefined && !isValidStoredReportDate(params.reportDate)) return false;
  if (params.expectedRegulationVersionId === null || params.basisStatisticsRevision === null) {
    return false;
  }
  const hasOpenRankingReview = params.rankingCases.some(
    (rc) => rc.reviewStatus === 'NEEDS_REVIEW' || rc.reviewStatus === 'PENDING_REVIEW',
  );
  if (hasOpenRankingReview) return false;
  const currentReports = [
    ...new Set(
      params.officialReportVersionIds
        .filter((id): id is string => typeof id === 'string')
        .map((id) => id.toLowerCase()),
    ),
  ].sort(compareUtf8Bytes);
  const effectiveRankingIds = [
    ...new Set(
      params.rankingCases
        .filter((rc) => rc.reviewStatus === 'CLEAR' && rc.currentApprovedVersionId)
        .map((rc) => rc.currentApprovedVersionId!.toLowerCase()),
    ),
  ].sort(compareUtf8Bytes);
  return sameSummaryBasis(
    {
      ...parsed.basis,
      basisStatisticsRevision: params.basisStatisticsRevision.toString(),
    },
    {
      regulationVersionId: params.expectedRegulationVersionId,
      basisStatisticsRevision: params.currentStatisticsRevision.toString(),
      officialReportVersionIds: currentReports,
      rankingResolutionVersionIds: effectiveRankingIds,
    },
  );
}

/** Validates required metadata for creating a new summary Draft or successor. */
export function assertNewSummaryDraftMetadata(input: SummaryDraftMetadataInput) {
  const reportDate = normalizeIsoDate(input.reportDate);
  if (typeof input.basisStatisticsRevision !== 'bigint' || input.basisStatisticsRevision < 0n) {
    throw new Error('New summary Draft requires a nonnegative bigint basisStatisticsRevision.');
  }
  const sourceSnapshot = readSummarySnapshot(input.sourceSnapshot);
  const predecessorVersionId =
    input.predecessorVersionId === null || input.predecessorVersionId === undefined
      ? null
      : isUuid(input.predecessorVersionId)
        ? input.predecessorVersionId.toLowerCase()
        : (() => {
            throw new Error('Invalid predecessorVersionId.');
          })();
  if (predecessorVersionId !== null) {
    if (typeof input.reason !== 'string') {
      throw new Error('Summary successor requires a reason.');
    }
    return {
      reportDate,
      basisStatisticsRevision: input.basisStatisticsRevision,
      sourceSnapshot,
      predecessorVersionId,
      reason: businessText(input.reason, 'reason'),
    };
  }
  return {
    reportDate,
    basisStatisticsRevision: input.basisStatisticsRevision,
    sourceSnapshot,
    predecessorVersionId: null,
    reason: null,
  };
}
