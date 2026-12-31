import {
  ABSENT_LABEL,
  SUMMARY_SNAPSHOT_SCHEMA_VERSION,
  type SeasonSummarySnapshot,
} from '../../src/season-regulations/summary-snapshot-schema';

/** Builds a strict schema-v1 summary snapshot fixture for Phase 2–5 tests. */
export function makeValidSummarySnapshot(
  basis: {
    regulationVersionId: string;
    officialReportVersionIds?: readonly string[];
    rankingResolutionVersionIds?: readonly string[];
  },
  seasonName = 'Fixture Season',
): SeasonSummarySnapshot {
  const sortUnique = (ids: readonly string[] = []) =>
    [...new Set(ids.map((id) => id.toLowerCase()))].sort();
  return {
    basis: {
      regulationVersionId: basis.regulationVersionId.toLowerCase(),
      officialReportVersionIds: sortUnique(basis.officialReportVersionIds),
      rankingResolutionVersionIds: sortUnique(basis.rankingResolutionVersionIds),
    },
    content: {
      schemaVersion: SUMMARY_SNAPSHOT_SCHEMA_VERSION,
      seasonName,
      podium: [
        { position: 1, label: 'Vô địch', clubs: [], absenceLabel: ABSENT_LABEL },
        { position: 2, label: 'Á quân', clubs: [], absenceLabel: ABSENT_LABEL },
        { position: 3, label: 'Hạng ba', clubs: [], absenceLabel: ABSENT_LABEL },
      ],
      relegated: [],
      relegatedAbsence: ABSENT_LABEL,
      topScorer: { value: null, recipients: [], absenceLabel: ABSENT_LABEL },
      goldenGlove: { value: null, recipients: [], absenceLabel: ABSENT_LABEL },
      totalCompetitionGoals: 0,
    },
  };
}
