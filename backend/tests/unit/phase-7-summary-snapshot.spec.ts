import {
  ABSENT_LABEL,
  assertNewSummaryDraftMetadata,
  buildSummarySnapshot,
  isValidStoredSummarySnapshot,
  matchesEffectiveSummaryBasis,
  parseSummarySnapshot,
  sameSummaryBasis,
} from '../../src/statistics-reporting/summary-snapshot';
import { validSummarySnapshot } from '../../src/season-regulations/season-dependencies.service';
import { labelSummaryVersion } from '../../src/statistics-reporting/summary-readiness.service';
import { absence, completeFour } from '../fixtures/phase-7-expected';

const uuid = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;

describe('summary snapshot builder and strict reader (T042)', () => {
  const baseBasis = {
    regulationVersionId: uuid(1),
    officialReportVersionIds: [uuid(11), uuid(10)],
    rankingResolutionVersionIds: [uuid(21), uuid(20)],
  };

  test('builds shared podium 1,2,2,4 with explicit absent third place and R=0', () => {
    const snapshot = buildSummarySnapshot({
      seasonName: 'Premier League 2026',
      basis: baseBasis,
      completeRegularSeason: true,
      unresolvedTieCount: 0,
      relegationCount: absence.sharedSecond.relegationCount,
      standings: [
        { clubId: uuid(101), name: 'A', rank: 1, goalsFor: 6, goalsAgainst: 2 },
        { clubId: uuid(102), name: 'B', rank: 2, goalsFor: 4, goalsAgainst: 3 },
        { clubId: uuid(103), name: 'C', rank: 2, goalsFor: 4, goalsAgainst: 3 },
        { clubId: uuid(104), name: 'D', rank: 4, goalsFor: 1, goalsAgainst: 7 },
      ],
      topScorers: {
        value: 3,
        recipients: [
          {
            playerId: uuid(201),
            contexts: [
              { name: 'Nguyễn Văn B', club: 'A' },
              { name: 'Nguyễn Văn A', club: 'B' },
            ],
          },
          { playerId: uuid(202), contexts: [{ name: 'Nguyễn An', club: 'C' }] },
        ],
      },
      goldenGloves: {
        value: 2,
        recipients: [{ playerId: uuid(301), contexts: [{ name: 'Trần Bình', club: 'A' }] }],
      },
      totalCompetitionGoals: 15,
    });

    expect(validSummarySnapshot(snapshot)).toBe(true);
    expect(snapshot.basis.officialReportVersionIds).toEqual([uuid(10), uuid(11)]);
    expect(snapshot.basis.rankingResolutionVersionIds).toEqual([uuid(20), uuid(21)]);
    expect(snapshot.content.podium).toEqual([
      {
        position: 1,
        label: 'Vô địch',
        clubs: [{ clubId: uuid(101), name: 'A' }],
        absenceLabel: null,
      },
      {
        position: 2,
        label: 'Á quân',
        clubs: [
          { clubId: uuid(102), name: 'B' },
          { clubId: uuid(103), name: 'C' },
        ],
        absenceLabel: null,
      },
      { position: 3, label: 'Hạng ba', clubs: [], absenceLabel: ABSENT_LABEL },
    ]);
    expect(snapshot.content.relegated).toEqual([]);
    expect(snapshot.content.relegatedAbsence).toBe(ABSENT_LABEL);
    // Namesakes stay distinct by playerId; multi-name player preserves exact (name, club) pairs.
    expect(snapshot.content.topScorer.recipients).toHaveLength(2);
    expect(snapshot.content.topScorer.recipients[0].contexts).toEqual([
      { name: 'Nguyễn Văn B', club: 'A' },
      { name: 'Nguyễn Văn A', club: 'B' },
    ]);
    expect(parseSummarySnapshot(snapshot)).toEqual(snapshot);
  });

  test('encodes explicit absences for own-goal-only and both-concede scenarios', () => {
    const snapshot = buildSummarySnapshot({
      seasonName: 'Absence Fixture',
      basis: {
        regulationVersionId: uuid(1),
        officialReportVersionIds: [uuid(10)],
        rankingResolutionVersionIds: [],
      },
      completeRegularSeason: true,
      unresolvedTieCount: 0,
      relegationCount: 1,
      standings: [
        { clubId: uuid(101), name: 'Alpha', rank: 1, goalsFor: 1, goalsAgainst: 0 },
        { clubId: uuid(102), name: 'Beta', rank: 2, goalsFor: 0, goalsAgainst: 1 },
      ],
      topScorers: { value: null, recipients: [] },
      goldenGloves: { value: null, recipients: [] },
      totalCompetitionGoals: absence.ownGoalThenDraw.totalGoals,
    });

    expect(snapshot.content.topScorer).toEqual({
      value: null,
      recipients: [],
      absenceLabel: ABSENT_LABEL,
    });
    expect(snapshot.content.goldenGlove).toEqual({
      value: null,
      recipients: [],
      absenceLabel: ABSENT_LABEL,
    });
    expect(snapshot.content.relegated).toEqual([
      { no: 1, rank: 2, clubId: uuid(102), name: 'Beta' },
    ]);
    expect(snapshot.content.relegatedAbsence).toBeNull();
  });

  test('preserves input club-code order within shared ranks and rejects relegation boundary ties', () => {
    const ordered = buildSummarySnapshot({
      seasonName: 'Code Order',
      basis: baseBasis,
      completeRegularSeason: true,
      unresolvedTieCount: 0,
      relegationCount: 1,
      standings: [
        { clubId: uuid(199), name: 'Alpha Code', rank: 1, goalsFor: 4, goalsAgainst: 1 },
        { clubId: uuid(101), name: 'Beta Code', rank: 1, goalsFor: 4, goalsAgainst: 1 },
        { clubId: uuid(102), name: 'Gamma Code', rank: 3, goalsFor: 1, goalsAgainst: 7 },
      ],
      topScorers: { value: null, recipients: [] },
      goldenGloves: { value: null, recipients: [] },
      totalCompetitionGoals: 9,
    });
    expect(ordered.content.podium[0].clubs.map((c) => c.name)).toEqual(['Alpha Code', 'Beta Code']);
    expect(() =>
      buildSummarySnapshot({
        seasonName: 'Tie Boundary',
        basis: baseBasis,
        completeRegularSeason: true,
        unresolvedTieCount: 0,
        relegationCount: 1,
        standings: completeFour.clubs.map((i) => ({
          clubId: uuid(100 + i),
          name: `Club ${i}`,
          rank: 1,
          goalsFor: 3,
          goalsAgainst: 3,
        })),
        topScorers: { value: null, recipients: [] },
        goldenGloves: { value: null, recipients: [] },
        totalCompetitionGoals: completeFour.totalGoals,
      }),
    ).toThrow(/relegation boundary tie/i);
  });

  test('reconciles completeFour joint positive leaders and competition total', () => {
    const snapshot = buildSummarySnapshot({
      seasonName: 'Complete Four',
      basis: baseBasis,
      completeRegularSeason: true,
      unresolvedTieCount: 0,
      relegationCount: 0,
      standings: completeFour.clubs.map((i) => ({
        clubId: uuid(100 + i),
        name: `Club ${i}`,
        rank: 1,
        goalsFor: 3,
        goalsAgainst: 3,
      })),
      topScorers: {
        value: completeFour.goalsEach,
        recipients: completeFour.topScorers.map((code, i) => ({
          playerId: uuid(200 + i),
          contexts: [{ name: code, club: `Club ${i}` }],
        })),
      },
      goldenGloves: {
        value: completeFour.cleanSheetsEach,
        recipients: completeFour.goldenGloves.map((code, i) => ({
          playerId: uuid(300 + i),
          contexts: [{ name: code, club: `Club ${i}` }],
        })),
      },
      totalCompetitionGoals: completeFour.totalGoals,
    });
    expect(snapshot.content.podium[0].clubs).toHaveLength(4);
    expect(snapshot.content.podium[1].absenceLabel).toBe(ABSENT_LABEL);
    expect(snapshot.content.podium[2].absenceLabel).toBe(ABSENT_LABEL);
    expect(snapshot.content.topScorer.recipients).toHaveLength(4);
    expect(snapshot.content.goldenGlove.recipients).toHaveLength(4);
  });

  test('rejects malformed snapshots, unsorted basis lists, and incomplete draft metadata', () => {
    const valid = buildSummarySnapshot({
      seasonName: 'Valid',
      basis: baseBasis,
      completeRegularSeason: true,
      unresolvedTieCount: 0,
      relegationCount: 0,
      standings: [{ clubId: uuid(101), name: 'A', rank: 1, goalsFor: 0, goalsAgainst: 0 }],
      topScorers: { value: null, recipients: [] },
      goldenGloves: { value: null, recipients: [] },
      totalCompetitionGoals: 0,
    });

    expect(parseSummarySnapshot({ ...valid, extra: true })).toBeNull();
    expect(
      parseSummarySnapshot({
        ...valid,
        basis: { ...valid.basis, officialReportVersionIds: [uuid(11), uuid(10)] },
      }),
    ).toBeNull();
    expect(
      parseSummarySnapshot({
        ...valid,
        content: { ...valid.content, schemaVersion: 2 },
      }),
    ).toBeNull();

    expect(() =>
      assertNewSummaryDraftMetadata({
        reportDate: '2026-12-29',
        basisStatisticsRevision: 2n,
        sourceSnapshot: valid,
        predecessorVersionId: uuid(99),
        reason: '   ',
      }),
    ).toThrow();
    expect(
      sameSummaryBasis(
        { ...valid.basis, basisStatisticsRevision: '2' },
        { ...valid.basis, basisStatisticsRevision: '2', rankingResolutionVersionIds: [uuid(20)] },
      ),
    ).toBe(false);
    expect(
      sameSummaryBasis(
        { ...valid.basis, basisStatisticsRevision: '2' },
        { ...valid.basis, basisStatisticsRevision: '3' },
      ),
    ).toBe(false);
  });

  test('S01: rejects legacy non-schemaVersion snapshot across all official validators', () => {
    const legacy = {
      basis: {
        regulationVersionId: uuid(1),
        officialReportVersionIds: [uuid(10)],
        rankingResolutionVersionIds: [],
      },
      content: { foo: 1 },
    };
    expect(parseSummarySnapshot(legacy)).toBeNull();
    expect(isValidStoredSummarySnapshot(legacy)).toBe(false);
    expect(validSummarySnapshot(legacy)).toBe(false);
    expect(
      matchesEffectiveSummaryBasis({
        snapshot: legacy,
        basisStatisticsRevision: 2n,
        currentStatisticsRevision: 2n,
        expectedRegulationVersionId: uuid(1),
        officialReportVersionIds: [uuid(10)],
        rankingCases: [],
      }),
    ).toBe(false);
    // Also reject empty object and malformed content with schemaVersion.
    expect(isValidStoredSummarySnapshot({})).toBe(false);
    expect(validSummarySnapshot({})).toBe(false);
    expect(
      isValidStoredSummarySnapshot({
        basis: {},
        content: { foo: 1 },
      }),
    ).toBe(false);
    expect(
      validSummarySnapshot({
        basis: {},
        content: { foo: 1 },
      }),
    ).toBe(false);
    // Reject null reportDate even with valid snapshot and matching basis.
    const validForDate = buildSummarySnapshot({
      seasonName: 'Valid Date Check',
      basis: baseBasis,
      completeRegularSeason: true,
      unresolvedTieCount: 0,
      relegationCount: 0,
      standings: [{ clubId: uuid(101), name: 'A', rank: 1, goalsFor: 0, goalsAgainst: 0 }],
      topScorers: { value: null, recipients: [] },
      goldenGloves: { value: null, recipients: [] },
      totalCompetitionGoals: 0,
    });
    expect(
      matchesEffectiveSummaryBasis({
        snapshot: validForDate,
        reportDate: null,
        basisStatisticsRevision: 2n,
        currentStatisticsRevision: 2n,
        expectedRegulationVersionId: uuid(1),
        officialReportVersionIds: [uuid(10), uuid(11)],
        rankingCases: [],
      }),
    ).toBe(false);
    // Reject invalid calendar date string.
    expect(
      matchesEffectiveSummaryBasis({
        snapshot: validForDate,
        reportDate: '2026-02-30',
        basisStatisticsRevision: 2n,
        currentStatisticsRevision: 2n,
        expectedRegulationVersionId: uuid(1),
        officialReportVersionIds: [uuid(10), uuid(11)],
        rankingCases: [],
      }),
    ).toBe(false);
  });

  test('C02: labelSummaryVersion consistently classifies all five summary version labels', () => {
    expect(labelSummaryVersion({ id: uuid(1), state: 'CONFIRMED' }, uuid(1))).toBe(
      'CURRENT_CONFIRMED',
    );
    expect(labelSummaryVersion({ id: uuid(2), state: 'DRAFT' }, null)).toBe('ACTIVE_DRAFT');
    expect(labelSummaryVersion({ id: uuid(2), state: 'SUBMITTED' }, null)).toBe('ACTIVE_SUBMITTED');
    expect(labelSummaryVersion({ id: uuid(2), state: 'DRAFT' }, uuid(1))).toBe('ACTIVE_SUCCESSOR');
    expect(labelSummaryVersion({ id: uuid(2), state: 'SUBMITTED' }, uuid(1))).toBe(
      'ACTIVE_SUCCESSOR',
    );
    expect(labelSummaryVersion({ id: uuid(2), state: 'CONFIRMED' }, uuid(1))).toBe('HISTORICAL');
    expect(labelSummaryVersion({ id: uuid(2), state: 'WITHDRAWN' }, null)).toBe('HISTORICAL');
  });

  test('R2-04: sorts historical award contexts by UTF-8 byte order matching PostgreSQL COLLATE "C"', () => {
    const extIdeograph = '\u{20000}'; // 𠀀 — UTF-8 F0 A0 80 80, UTF-16 D840 DC00
    const fullwidthA = '\uFF21'; // Ａ — UTF-8 EF BC A1, UTF-16 FF21
    const snap = buildSummarySnapshot({
      seasonName: 'Unicode Sort Season',
      basis: baseBasis,
      completeRegularSeason: true,
      unresolvedTieCount: 0,
      relegationCount: 0,
      standings: [
        { clubId: uuid(101), name: 'CLB Một', rank: 1, goalsFor: 2, goalsAgainst: 2 },
        { clubId: uuid(102), name: 'CLB Hai', rank: 2, goalsFor: 2, goalsAgainst: 2 },
      ],
      topScorers: {
        value: 2,
        recipients: [
          {
            playerId: uuid(201),
            contexts: [
              { name: extIdeograph, club: 'CLB B' },
              { name: 'Nguyễn Văn Đức', club: 'CLB A' },
              { name: fullwidthA, club: 'CLB B' },
              { name: 'Nguyễn Văn An', club: 'CLB A' },
              { name: 'Alpha', club: 'CLB A' },
            ],
          },
        ],
      },
      goldenGloves: { value: null, recipients: [] },
      totalCompetitionGoals: 4,
    });
    expect(snap.content.topScorer.recipients[0].contexts).toEqual([
      { name: 'Alpha', club: 'CLB A' },
      { name: 'Nguyễn Văn An', club: 'CLB A' },
      { name: 'Nguyễn Văn Đức', club: 'CLB A' },
      { name: fullwidthA, club: 'CLB B' },
      { name: extIdeograph, club: 'CLB B' },
    ]);
    // UTF-16 reversed order [𠀀, Ａ] MUST be rejected by parseSummarySnapshot.
    const utf16Reversed = {
      ...snap,
      content: {
        ...snap.content,
        topScorer: {
          ...snap.content.topScorer,
          recipients: [
            {
              playerId: uuid(201),
              contexts: [
                { name: extIdeograph, club: 'CLB B' },
                { name: fullwidthA, club: 'CLB B' },
              ],
            },
          ],
        },
      },
    };
    expect(parseSummarySnapshot(utf16Reversed)).toBeNull();
  });
});
