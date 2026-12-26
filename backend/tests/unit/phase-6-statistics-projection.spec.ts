import { ApplicationError } from '../../src/platform/application-error';
import type { PublicReadContext } from '../../src/platform/public-read-execution';
import { SeasonStatistics } from '../../src/statistics-reporting/season-statistics.service';
import type { StatisticsQueryService } from '../../src/statistics-reporting/statistics-query.service';
import { StatisticsPublicReadService } from '../../src/statistics-reporting/statistics-public-read.service';

const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;

const seasonId = id(1);
const regVersionId = id(2);
const clubA = { id: id(10), name: 'CLB A Mùa Giải', abbreviation: 'CLA' };
const clubB = { id: id(11), name: 'CLB B Mùa Giải', abbreviation: 'CLB' };
const clubC = { id: id(12), name: 'CLB C Mùa Giải', abbreviation: 'CLC' };
const groundA = { id: id(20), name: 'Sân A' };
const groundB = { id: id(21), name: 'Sân B' };
const groundC = { id: id(22), name: 'Sân C' };
const playerQualified = id(101);
const playerStatsOnly = id(102);
const playerErroneous = id(103);
const keeperA = id(104);
const keeperB = id(105);
const report1 = id(501);
const report2 = id(502);
const match1 = id(601);
const match2 = id(602);
const assetQualified = id(801);
const assetStatsOnly = id(802);

const completeRankingPriority = [
  { position: 1, criterionCode: 'POINTS' },
  { position: 2, criterionCode: 'GOAL_DIFFERENCE' },
  { position: 3, criterionCode: 'GOALS_FOR' },
];

const completeRule = {
  id: regVersionId,
  seasonId,
  state: 'EFFECTIVE',
  winPoints: 3,
  drawPoints: 1,
  lossPoints: -1,
  qualificationCount: 1,
  relegationCount: 1,
  rankingPriority: completeRankingPriority,
};

function approvedClubRow(club: typeof clubA, ground: typeof groundA, appId: string, verId: string) {
  return {
    id: appId,
    seasonId,
    clubId: club.id,
    currentAcceptedVersionId: verId,
    currentAcceptedVersion: {
      id: verId,
      seasonId,
      caseId: appId,
      state: 'APPROVED',
      homeStadiumId: ground.id,
      coachName: 'HLV ' + club.abbreviation,
      officialSnapshot: {
        club: {
          id: club.id,
          code: 'INTERNAL_CODE',
          name: club.name,
          abbreviation: club.abbreviation,
        },
        homeStadium: { id: ground.id, name: ground.name },
        coachName: 'HLV ' + club.abbreviation,
      },
    },
  };
}

function validRegistrationRow(
  regId: string,
  verId: string,
  playerId: string,
  club: typeof clubA,
  fullName: string,
  disposition: string = 'ACTIVE',
) {
  const start = '2026-08-01T00:00:00.000Z';
  return {
    id: regId,
    seasonId,
    clubId: club.id,
    playerId,
    currentValidatedVersionId: verId,
    currentValidatedVersion: {
      id: verId,
      seasonId,
      caseId: regId,
      state: 'VALID',
      shirtNumber: 9,
      playingStart: new Date(start),
      playingEnd: null,
      u21Finding: true,
      homegrownFinding: null,
      playingDisposition: disposition,
      officialSnapshot: {
        season: { id: seasonId },
        club: { id: club.id, name: club.name, abbreviation: club.abbreviation },
        player: {
          id: playerId,
          fullName,
          birthDate: '2007-02-03',
          nationalityCode: 'VN',
          positionCode: 'ST',
        },
        registration: {
          caseId: regId,
          versionId: verId,
          shirtNumber: 9,
          playingStart: start,
          playingEnd: null,
          u21Finding: true,
          homegrownFinding: null,
        },
      },
    },
  };
}

function createStatsDb(overrides?: {
  season?: unknown;
  matches?: unknown[];
  confirmedReports?: unknown[];
  currentOfficialReports?: unknown[];
  freeze?: unknown;
  regulationById?: unknown;
  effectiveRegulation?: unknown;
  clubProjectionCount?: number;
  playerProjectionCount?: number;
  clubApplications?: unknown[];
  playerRegistrations?: unknown[];
  nationalities?: unknown[];
  players?: unknown[];
  regulationThrows?: unknown;
}) {
  const assertLockCoverage = jest.fn();
  const forbidden = jest.fn(() => {
    throw new Error('unexpected write or database access');
  });

  const matchReportVersion = {
    findMany: jest.fn(async (args?: { where?: { id?: { in?: string[] } } }) => {
      if (args?.where?.id?.in) {
        return overrides?.currentOfficialReports ?? [];
      }
      return overrides?.confirmedReports ?? [];
    }),
  };

  const regulationVersion = {
    findUnique: jest.fn(async () => {
      if (overrides?.regulationThrows) throw overrides.regulationThrows;
      return overrides?.regulationById ?? null;
    }),
    findFirst: jest.fn(async () => {
      if (overrides?.regulationThrows) throw overrides.regulationThrows;
      return overrides?.effectiveRegulation ?? null;
    }),
  };

  const db = new Proxy(
    {
      season: {
        findUnique: jest.fn(async () => overrides?.season ?? null),
      },
      match: {
        findMany: jest.fn(async () => overrides?.matches ?? []),
      },
      matchReportVersion,
      seasonResultFreeze: {
        findUnique: jest.fn(async () => overrides?.freeze ?? null),
      },
      regulationVersion,
      clubSeasonStats: {
        count: jest.fn(async () => overrides?.clubProjectionCount ?? 0),
      },
      playerSeasonStats: {
        count: jest.fn(async () => overrides?.playerProjectionCount ?? 0),
      },
      clubApplication: {
        findMany: jest.fn(async () => overrides?.clubApplications ?? []),
      },
      playerRegistration: {
        findMany: jest.fn(async () => overrides?.playerRegistrations ?? []),
      },
      position: {
        findMany: jest.fn(async () => [
          { code: 'ST', vietnameseLabel: 'Tiền đạo cắm' },
          { code: 'GK', vietnameseLabel: 'Thủ môn' },
        ]),
      },
      nationality: {
        findMany: jest.fn(
          async () => overrides?.nationalities ?? [{ code: 'VN', vietnameseLabel: 'Việt Nam' }],
        ),
      },
      player: {
        findMany: jest.fn(async () => overrides?.players ?? []),
      },
    },
    {
      get(target, key) {
        return Object.hasOwn(target, key) ? Reflect.get(target, key) : forbidden();
      },
    },
  );

  const context = Object.freeze({
    db,
    asOf: '2027-01-01T00:00:00.000Z',
    assertLockCoverage,
  }) as unknown as PublicReadContext;

  return {
    context,
    assertLockCoverage,
    matchReportVersion,
    playerFindMany: db.player.findMany,
    playerRegistrationFindMany: db.playerRegistration.findMany,
    positionFindMany: db.position.findMany,
    nationalityFindMany: db.nationality.findMany,
    forbidden,
  };
}

describe('PHASE 6 public statistics readiness and adapter (T011/T012)', () => {
  it('classifies legitimate insufficient basis vs verified zero vs valid Closed/frozen vs corrupt/outage', async () => {
    const statistics = new SeasonStatistics();

    // 1. Legitimately insufficient basis: no official results, null currentRegulationVersionId, no EFFECTIVE regulation, revision 0.
    const insufficient = createStatsDb({
      season: {
        id: seasonId,
        state: 'OPEN',
        currentRegulationVersionId: null,
        statisticsRevision: 0n,
        statisticsBasisDigest: null,
      },
      matches: [],
      confirmedReports: [],
      freeze: null,
      effectiveRegulation: null,
    });
    await expect(statistics.classifyPublicReadiness(insufficient.context, seasonId)).resolves.toBe(
      'INSUFFICIENT',
    );
    expect(insufficient.assertLockCoverage).toHaveBeenCalledWith([
      { kind: 'season', key: seasonId, mode: 'shared' },
    ]);

    // 2. Verified zero ready: no official results, valid EFFECTIVE regulation with complete calculation rules (even with 0 clubs).
    const zeroReady = createStatsDb({
      season: {
        id: seasonId,
        state: 'OPEN',
        currentRegulationVersionId: regVersionId,
        statisticsRevision: 0n,
        statisticsBasisDigest: null,
      },
      matches: [],
      confirmedReports: [],
      freeze: null,
      regulationById: completeRule,
    });
    await expect(statistics.classifyPublicReadiness(zeroReady.context, seasonId)).resolves.toBe(
      'READY',
    );

    // 3. Valid Closed season with official results & complete frozen ranking basis (currentRegulationVersionId not required).
    const closedFrozen = createStatsDb({
      season: {
        id: seasonId,
        state: 'CLOSED',
        currentRegulationVersionId: null,
        statisticsRevision: 3n,
        statisticsBasisDigest: 'a'.repeat(64),
      },
      matches: [{ id: match1, officialReportVersionId: report1 }],
      confirmedReports: [{ id: report1, matchId: match1 }],
      freeze: {
        seasonId,
        firstOfficialReportVersionId: report1,
        rankingRegulationVersionId: regVersionId,
      },
      regulationById: { ...completeRule, state: 'SUPERSEDED' },
    });
    await expect(statistics.classifyPublicReadiness(closedFrozen.context, seasonId)).resolves.toBe(
      'READY',
    );

    // 4. Corrupt: missing freeze despite official results -> SOURCE_UNAVAILABLE (never INSUFFICIENT).
    const missingFreeze = createStatsDb({
      season: {
        id: seasonId,
        state: 'OPEN',
        currentRegulationVersionId: regVersionId,
        statisticsRevision: 1n,
        statisticsBasisDigest: 'a'.repeat(64),
      },
      matches: [{ id: match1, officialReportVersionId: report1 }],
      confirmedReports: [{ id: report1, matchId: match1 }],
      freeze: null,
    });
    await expect(statistics.classifyPublicReadiness(missingFreeze.context, seasonId)).resolves.toBe(
      'SOURCE_UNAVAILABLE',
    );

    // 5. Corrupt: dangling currentRegulationVersionId (points to null row) -> SOURCE_UNAVAILABLE.
    const danglingReg = createStatsDb({
      season: {
        id: seasonId,
        state: 'OPEN',
        currentRegulationVersionId: regVersionId,
        statisticsRevision: 0n,
        statisticsBasisDigest: null,
      },
      matches: [],
      confirmedReports: [],
      freeze: null,
      regulationById: null,
    });
    await expect(statistics.classifyPublicReadiness(danglingReg.context, seasonId)).resolves.toBe(
      'SOURCE_UNAVAILABLE',
    );

    // 6. Corrupt: currentRegulationVersionId is null but an EFFECTIVE regulation exists -> SOURCE_UNAVAILABLE.
    const mismatchedPointer = createStatsDb({
      season: {
        id: seasonId,
        state: 'OPEN',
        currentRegulationVersionId: null,
        statisticsRevision: 0n,
        statisticsBasisDigest: null,
      },
      matches: [],
      confirmedReports: [],
      freeze: null,
      effectiveRegulation: { id: regVersionId },
    });
    await expect(
      statistics.classifyPublicReadiness(mismatchedPointer.context, seasonId),
    ).resolves.toBe('SOURCE_UNAVAILABLE');

    // 7. Corrupt: retained freeze with zero official matches -> SOURCE_UNAVAILABLE.
    const orphanFreeze = createStatsDb({
      season: {
        id: seasonId,
        state: 'OPEN',
        currentRegulationVersionId: null,
        statisticsRevision: 0n,
        statisticsBasisDigest: null,
      },
      matches: [],
      confirmedReports: [],
      freeze: {
        seasonId,
        firstOfficialReportVersionId: report1,
        rankingRegulationVersionId: regVersionId,
      },
    });
    await expect(statistics.classifyPublicReadiness(orphanFreeze.context, seasonId)).resolves.toBe(
      'SOURCE_UNAVAILABLE',
    );

    // 8. Database outage/timeout -> SOURCE_UNAVAILABLE (never INSUFFICIENT).
    const outage = createStatsDb({
      season: {
        id: seasonId,
        state: 'OPEN',
        currentRegulationVersionId: regVersionId,
        statisticsRevision: 0n,
        statisticsBasisDigest: null,
      },
      matches: [],
      confirmedReports: [],
      freeze: null,
      regulationThrows: new Error('connection timeout'),
    });
    await expect(statistics.classifyPublicReadiness(outage.context, seasonId)).resolves.toBe(
      'SOURCE_UNAVAILABLE',
    );

    // 9. Stray projection rows with null regulation -> SOURCE_UNAVAILABLE (never INSUFFICIENT).
    const strayProjection = createStatsDb({
      season: {
        id: seasonId,
        state: 'OPEN',
        currentRegulationVersionId: null,
        statisticsRevision: 0n,
        statisticsBasisDigest: null,
      },
      matches: [],
      confirmedReports: [],
      freeze: null,
      effectiveRegulation: null,
      clubProjectionCount: 1,
    });
    await expect(
      statistics.classifyPublicReadiness(strayProjection.context, seasonId),
    ).resolves.toBe('SOURCE_UNAVAILABLE');

    // 10. Known rollback (P2034) must propagate for transaction retry, never collapse to SOURCE_UNAVAILABLE.
    const rollback = createStatsDb({
      season: {
        id: seasonId,
        state: 'OPEN',
        currentRegulationVersionId: regVersionId,
        statisticsRevision: 0n,
        statisticsBasisDigest: null,
      },
      matches: [],
      confirmedReports: [],
      freeze: null,
      regulationThrows: { code: 'P2034' },
    });
    await expect(statistics.classifyPublicReadiness(rollback.context, seasonId)).rejects.toEqual({
      code: 'P2034',
    });
  });

  it('calls StatisticsQueryService.snapshot once, uses approved official descriptions instead of live labels, preserves shared ranks/signed points/equal leaders and independent profile/media qualification', async () => {
    const statistics = new SeasonStatistics();
    const snapshot = jest.fn(async () => ({
      seasonId,
      freshness: 'CURRENT' as const,
      statisticsRevision: '4',
      currentOfficialReportVersionIds: [report1, report2],
      completeRegularSeason: false,
      clubRows: [
        {
          clubId: clubB.id, // common engine code-order places B ahead of A on shared rank 1
          club: { id: clubB.id, code: 'CODE_B', name: 'LIVE MASTER B', abbreviation: 'LMB' },
          played: 1,
          wins: 1,
          draws: 0,
          losses: 0,
          goalsFor: 2,
          goalsAgainst: 0,
          goalDifference: 2,
          points: '3',
          rank: 1,
        },
        {
          clubId: clubA.id,
          club: { id: clubA.id, code: 'CODE_A', name: 'LIVE MASTER A', abbreviation: 'LMA' },
          played: 1,
          wins: 1,
          draws: 0,
          losses: 0,
          goalsFor: 2,
          goalsAgainst: 0,
          goalDifference: 2,
          points: '3',
          rank: 1,
        },
        {
          clubId: clubC.id,
          club: { id: clubC.id, code: 'CODE_C', name: 'LIVE MASTER C', abbreviation: 'LMC' },
          played: 2,
          wins: 0,
          draws: 0,
          losses: 2,
          goalsFor: 0,
          goalsAgainst: 4,
          goalDifference: -4,
          points: '-2',
          rank: 3,
        },
      ],
      playerRows: [
        {
          playerId: playerQualified,
          goals: 2,
          cleanSheets: 0,
          player: { id: playerQualified, code: 'P1', fullName: 'LIVE MASTER RENAMED P1' },
          clubContributions: [
            {
              clubId: clubA.id,
              club: { id: clubA.id, code: 'CODE_A', name: 'LIVE MASTER A', abbreviation: 'LMA' },
              goals: 1,
              cleanSheets: 0,
            },
            {
              clubId: clubB.id,
              club: { id: clubB.id, code: 'CODE_B', name: 'LIVE MASTER B', abbreviation: 'LMB' },
              goals: 1,
              cleanSheets: 0,
            },
          ],
        },
        {
          playerId: playerStatsOnly,
          goals: 2,
          cleanSheets: 0,
          player: { id: playerStatsOnly, code: 'P2', fullName: 'LIVE MASTER RENAMED P2' },
          clubContributions: [
            {
              clubId: clubB.id,
              club: { id: clubB.id, code: 'CODE_B', name: 'LIVE MASTER B', abbreviation: 'LMB' },
              goals: 2,
              cleanSheets: 0,
            },
          ],
        },
        {
          playerId: playerErroneous,
          goals: 1,
          cleanSheets: 0,
          player: { id: playerErroneous, code: 'P3', fullName: 'LIVE MASTER RENAMED P3' },
          clubContributions: [
            {
              clubId: clubA.id,
              club: { id: clubA.id, code: 'CODE_A', name: 'LIVE MASTER A', abbreviation: 'LMA' },
              goals: 1,
              cleanSheets: 0,
            },
          ],
        },
        {
          playerId: keeperA,
          goals: 0,
          cleanSheets: 1,
          player: { id: keeperA, code: 'KA', fullName: 'LIVE MASTER KA' },
          clubContributions: [
            {
              clubId: clubA.id,
              club: { id: clubA.id, code: 'CODE_A', name: 'LIVE MASTER A', abbreviation: 'LMA' },
              goals: 0,
              cleanSheets: 1,
            },
          ],
        },
        {
          playerId: keeperB,
          goals: 0,
          cleanSheets: 1,
          player: { id: keeperB, code: 'KB', name: 'LIVE MASTER KB' },
          clubContributions: [
            {
              clubId: clubB.id,
              club: { id: clubB.id, code: 'CODE_B', name: 'LIVE MASTER B', abbreviation: 'LMB' },
              goals: 0,
              cleanSheets: 1,
            },
          ],
        },
      ],
      standingGroups: [
        { rank: 1, clubIds: [clubB.id, clubA.id] },
        { rank: 3, clubIds: [clubC.id] },
      ],
      consequentialTieGroups: [],
      positiveScoringLeaders: [playerQualified, playerStatsOnly],
      positiveCleanSheetLeaders: [keeperA, keeperB],
      leadersTruncated: false,
      rankingResolutionStatus: 'NOT_REQUIRED' as const,
    }));

    const { context, matchReportVersion, playerFindMany } = createStatsDb({
      season: {
        id: seasonId,
        state: 'CLOSED',
        currentRegulationVersionId: null,
        statisticsRevision: 4n,
        statisticsBasisDigest: 'b'.repeat(64),
      },
      matches: [
        { id: match1, officialReportVersionId: report1 },
        { id: match2, officialReportVersionId: report2 },
      ],
      confirmedReports: [
        { id: id(500), matchId: match1 }, // superseded confirmed report on match1 (must stay ignored!)
        { id: report1, matchId: match1 },
        { id: report2, matchId: match2 },
      ],
      freeze: {
        seasonId,
        firstOfficialReportVersionId: report1,
        rankingRegulationVersionId: regVersionId,
      },
      regulationById: { ...completeRule, state: 'SUPERSEDED' },
      clubApplications: [
        approvedClubRow(clubA, groundA, id(40), id(50)),
        approvedClubRow(clubB, groundB, id(41), id(51)),
        approvedClubRow(clubC, groundC, id(42), id(52)),
      ],
      playerRegistrations: [
        // Qualified player has included membership (with a DIFFERENT lookup representative name than official report!)
        validRegistrationRow(
          id(201),
          id(301),
          playerQualified,
          clubA,
          'Lookup Representative Name',
        ),
        // Erroneous-only player MUST NOT qualify for profile or portrait
        validRegistrationRow(
          id(203),
          id(303),
          playerErroneous,
          clubA,
          'Erroneous Name',
          'RECORDED_ERRONEOUS',
        ),
        // Keeper A qualified (no portrait)
        validRegistrationRow(id(204), id(304), keeperA, clubA, 'Keeper A Lookup'),
      ],
      currentOfficialReports: [
        {
          id: report1,
          matchId: match1,
          seasonId,
          state: 'CONFIRMED',
          officialSnapshot: {
            schemaVersion: 1,
            source: { reportVersionId: report1, matchId: match1, seasonId },
            teams: { home: clubA, away: clubC },
            appearances: [
              {
                id: id(910),
                playerId: playerQualified,
                clubId: clubA.id,
                name: 'Official P1 at A',
              },
              {
                id: id(911),
                playerId: playerErroneous,
                clubId: clubA.id,
                name: 'Official Erroneous',
              },
              { id: id(912), playerId: keeperA, clubId: clubA.id, name: 'Official Keeper A' },
            ],
          },
        },
        {
          id: report2,
          matchId: match2,
          seasonId,
          state: 'CONFIRMED',
          officialSnapshot: {
            schemaVersion: 1,
            source: { reportVersionId: report2, matchId: match2, seasonId },
            teams: { home: clubB, away: clubC },
            appearances: [
              {
                id: id(920),
                playerId: playerQualified,
                clubId: clubB.id,
                name: 'Official P1 at B',
              },
              {
                id: id(921),
                playerId: playerStatsOnly,
                clubId: clubB.id,
                name: 'Official Stats Only',
              },
              { id: id(922), playerId: keeperB, clubId: clubB.id, name: 'Official Keeper B' },
            ],
          },
        },
      ],
      players: [
        {
          id: playerQualified,
          currentPortraitId: assetQualified,
          currentPortrait: {
            id: assetQualified,
            playerId: playerQualified,
            width: 240,
            height: 240,
            unreferencedAt: null,
            contentDeletedAt: null,
          },
        },
        {
          id: playerStatsOnly,
          currentPortraitId: assetStatsOnly,
          currentPortrait: {
            id: assetStatsOnly,
            playerId: playerStatsOnly,
            width: 240,
            height: 240,
            unreferencedAt: null,
            contentDeletedAt: null,
          },
        },
        {
          id: keeperA,
          currentPortraitId: null,
          currentPortrait: null,
        },
      ],
    });

    const adapter = new StatisticsPublicReadService(statistics, {
      snapshot,
    } as unknown as StatisticsQueryService);

    const result = await adapter.readSeason(context, seasonId);

    // Exactly ONE verified snapshot call; batched official reports queried ONLY for current pointers.
    expect(snapshot).toHaveBeenCalledTimes(1);
    expect(snapshot).toHaveBeenCalledWith(context, seasonId);
    expect(matchReportVersion.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: { in: [report1, report2] }, seasonId, state: 'CONFIRMED' },
      }),
    );
    // Portrait query targets ONLY qualified players (never stats-only or erroneous-only!).
    expect(playerFindMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: { in: [playerQualified, keeperA] } },
      }),
    );

    // Standings preserve common engine order (B before A), shared ranks, signed points & GD, approved seasonal club names.
    expect(result.standings).toEqual([
      {
        club: clubB,
        rank: 1,
        played: 1,
        wins: 1,
        draws: 0,
        losses: 0,
        goalsFor: 2,
        goalsAgainst: 0,
        goalDifference: 2,
        points: '3',
        sharedRank: true,
      },
      {
        club: clubA,
        rank: 1,
        played: 1,
        wins: 1,
        draws: 0,
        losses: 0,
        goalsFor: 2,
        goalsAgainst: 0,
        goalDifference: 2,
        points: '3',
        sharedRank: true,
      },
      {
        club: clubC,
        rank: 3,
        played: 2,
        wins: 0,
        draws: 0,
        losses: 2,
        goalsFor: 0,
        goalsAgainst: 4,
        goalDifference: -4,
        points: '-2',
        sharedRank: false,
      },
    ]);

    // Scorers: strictly positive goals, descending with stable player UUID tie; equal leaders both preserved.
    expect(result.scorers.map((r) => r.id)).toEqual([
      playerQualified,
      playerStatsOnly,
      playerErroneous,
    ]);
    expect(result.scoringLeaders.map((r) => r.id)).toEqual([playerQualified, playerStatsOnly]);
    expect(result.cleanSheets.map((r) => r.id)).toEqual([keeperA, keeperB]);
    expect(result.cleanSheetLeaders.map((r) => r.id)).toEqual([keeperA, keeperB]);

    // Official description contexts retain distinct club/official names (NOT lookup representative, NOT live master).
    const qualifiedEntry = result.playerStatsById.get(playerQualified)!;
    expect(qualifiedEntry.officialDescriptionContexts).toEqual([
      { club: clubA, fullName: 'Official P1 at A' },
      { club: clubB, fullName: 'Official P1 at B' },
    ]);
    expect(qualifiedEntry.profileAvailable).toBe(true);
    expect(qualifiedEntry.portrait).toEqual({
      id: assetQualified,
      seasonId,
      url: `/api/v1/public/seasons/${seasonId}/media/${assetQualified}`,
      width: 240,
      height: 240,
    });

    // Stats-only and erroneous-only players keep official stats/descriptions but gain NO profile or media authority.
    const statsOnlyEntry = result.playerStatsById.get(playerStatsOnly)!;
    expect(statsOnlyEntry.profileAvailable).toBe(false);
    expect(statsOnlyEntry.portrait).toBeNull();
    expect(statsOnlyEntry.officialDescriptionContexts).toEqual([
      { club: clubB, fullName: 'Official Stats Only' },
    ]);

    const erroneousEntry = result.playerStatsById.get(playerErroneous)!;
    expect(erroneousEntry.profileAvailable).toBe(false);
    expect(erroneousEntry.portrait).toBeNull();
    expect(erroneousEntry.officialDescriptionContexts).toEqual([
      { club: clubA, fullName: 'Official Erroneous' },
    ]);

    // Zero leakage of live master labels, club/player codes, or internal report/revision IDs in public rows.
    const publicJson = JSON.stringify({
      standings: result.standings,
      scorers: result.scorers,
      cleanSheets: result.cleanSheets,
      scoringLeaders: result.scoringLeaders,
      cleanSheetLeaders: result.cleanSheetLeaders,
    });
    expect(publicJson).not.toMatch(
      new RegExp(
        `LIVE MASTER|CODE_A|CODE_B|CODE_C|Lookup Representative|statisticsRevision|${report1}|${report2}`,
      ),
    );
    // Standings sources exclude player memberships/portraits; player-statistics sources include them.
    expect(result.standingsSources.some((s) => s.currentId === assetQualified)).toBe(false);
    expect(result.standingsSources.some((s) => s.currentId === id(301))).toBe(false);
    expect(result.playerStatisticsSources.some((s) => s.currentId === assetQualified)).toBe(true);
    expect(result.playerStatisticsSources.some((s) => s.currentId === report1)).toBe(true);
  });

  it('returns verified zero standings and no positive leaders when rules are valid and no official results exist', async () => {
    const statistics = new SeasonStatistics();
    const snapshot = jest.fn(async () => ({
      seasonId,
      freshness: 'CURRENT' as const,
      statisticsRevision: '0',
      currentOfficialReportVersionIds: [],
      completeRegularSeason: false,
      clubRows: [
        {
          clubId: clubA.id,
          club: { id: clubA.id, code: 'A', name: 'Live A', abbreviation: 'LA' },
          played: 0,
          wins: 0,
          draws: 0,
          losses: 0,
          goalsFor: 0,
          goalsAgainst: 0,
          goalDifference: 0,
          points: '0',
          rank: 1,
        },
        {
          clubId: clubB.id,
          club: { id: clubB.id, code: 'B', name: 'Live B', abbreviation: 'LB' },
          played: 0,
          wins: 0,
          draws: 0,
          losses: 0,
          goalsFor: 0,
          goalsAgainst: 0,
          goalDifference: 0,
          points: '0',
          rank: 1,
        },
      ],
      playerRows: [],
      standingGroups: [{ rank: 1, clubIds: [clubA.id, clubB.id] }],
      consequentialTieGroups: [],
      positiveScoringLeaders: [],
      positiveCleanSheetLeaders: [],
      leadersTruncated: false,
      rankingResolutionStatus: 'NOT_REQUIRED' as const,
    }));

    const { context } = createStatsDb({
      season: {
        id: seasonId,
        state: 'OPEN',
        currentRegulationVersionId: regVersionId,
        statisticsRevision: 0n,
        statisticsBasisDigest: null,
      },
      matches: [],
      confirmedReports: [],
      freeze: null,
      regulationById: completeRule,
      clubApplications: [
        approvedClubRow(clubA, groundA, id(40), id(50)),
        approvedClubRow(clubB, groundB, id(41), id(51)),
      ],
      playerRegistrations: [],
    });

    const adapter = new StatisticsPublicReadService(statistics, {
      snapshot,
    } as unknown as StatisticsQueryService);
    const result = await adapter.readSeason(context, seasonId);

    expect(snapshot).toHaveBeenCalledTimes(1);
    expect(result.standings).toHaveLength(2);
    expect(
      result.standings.every((row) => row.rank === 1 && row.sharedRank && row.points === '0'),
    ).toBe(true);
    expect(result.scorers).toEqual([]);
    expect(result.cleanSheets).toEqual([]);
    expect(result.scoringLeaders).toEqual([]);
    expect(result.cleanSheetLeaders).toEqual([]);
  });

  it('throws STATISTICS_NOT_READY only for typed insufficient basis and DEPENDENCY_UNAVAILABLE for corrupt projection or missing official snapshot', async () => {
    const statistics = new SeasonStatistics();

    // Typed insufficient -> 503 STATISTICS_NOT_READY, snapshot NOT invoked.
    const snapshotNotCalled = jest.fn();
    const insufficient = createStatsDb({
      season: {
        id: seasonId,
        state: 'OPEN',
        currentRegulationVersionId: null,
        statisticsRevision: 0n,
        statisticsBasisDigest: null,
      },
      matches: [],
      confirmedReports: [],
      freeze: null,
      effectiveRegulation: null,
    });
    const adapter1 = new StatisticsPublicReadService(statistics, {
      snapshot: snapshotNotCalled,
    } as unknown as StatisticsQueryService);
    await expect(adapter1.readSeason(insufficient.context, seasonId)).rejects.toMatchObject({
      status: 503,
      code: 'STATISTICS_NOT_READY',
    });
    expect(snapshotNotCalled).not.toHaveBeenCalled();

    // Corrupt projection verification failure -> 503 DEPENDENCY_UNAVAILABLE (NEVER STATISTICS_NOT_READY or zeros).
    const corruptSnapshot = jest.fn(async () => {
      throw new ApplicationError(
        503,
        'DEPENDENCY_UNAVAILABLE',
        'Nguồn thống kê chưa được xác minh.',
      );
    });
    const readyDb = createStatsDb({
      season: {
        id: seasonId,
        state: 'OPEN',
        currentRegulationVersionId: regVersionId,
        statisticsRevision: 1n,
        statisticsBasisDigest: 'a'.repeat(64),
      },
      matches: [{ id: match1, officialReportVersionId: report1 }],
      confirmedReports: [{ id: report1, matchId: match1 }],
      freeze: {
        seasonId,
        firstOfficialReportVersionId: report1,
        rankingRegulationVersionId: regVersionId,
      },
      regulationById: completeRule,
    });
    const adapter2 = new StatisticsPublicReadService(statistics, {
      snapshot: corruptSnapshot,
    } as unknown as StatisticsQueryService);
    await expect(adapter2.readSeason(readyDb.context, seasonId)).rejects.toMatchObject({
      status: 503,
      code: 'DEPENDENCY_UNAVAILABLE',
    });

    // Missing official report snapshot -> 503 DEPENDENCY_UNAVAILABLE (no live master fallback!).
    const missingOfficialSnapshotDb = createStatsDb({
      season: {
        id: seasonId,
        state: 'OPEN',
        currentRegulationVersionId: regVersionId,
        statisticsRevision: 1n,
        statisticsBasisDigest: 'a'.repeat(64),
      },
      matches: [{ id: match1, officialReportVersionId: report1 }],
      confirmedReports: [{ id: report1, matchId: match1 }],
      freeze: {
        seasonId,
        firstOfficialReportVersionId: report1,
        rankingRegulationVersionId: regVersionId,
      },
      regulationById: completeRule,
      clubApplications: [approvedClubRow(clubA, groundA, id(40), id(50))],
      currentOfficialReports: [
        {
          id: report1,
          matchId: match1,
          seasonId,
          state: 'CONFIRMED',
          officialSnapshot: null,
        },
      ],
    });
    const validOnePlayerSnapshot = jest.fn(async () => ({
      seasonId,
      freshness: 'CURRENT' as const,
      statisticsRevision: '1',
      currentOfficialReportVersionIds: [report1],
      completeRegularSeason: false,
      clubRows: [],
      playerRows: [
        {
          playerId: playerStatsOnly,
          goals: 1,
          cleanSheets: 0,
          player: { id: playerStatsOnly, code: 'P2', fullName: 'LIVE MASTER FALLBACK FORBIDDEN' },
          clubContributions: [
            {
              clubId: clubA.id,
              club: { id: clubA.id, code: 'A', name: 'Live A', abbreviation: 'LA' },
              goals: 1,
              cleanSheets: 0,
            },
          ],
        },
      ],
      standingGroups: [],
      consequentialTieGroups: [],
      positiveScoringLeaders: [playerStatsOnly],
      positiveCleanSheetLeaders: [],
      leadersTruncated: false,
      rankingResolutionStatus: 'NOT_REQUIRED' as const,
    }));
    const adapter3 = new StatisticsPublicReadService(statistics, {
      snapshot: validOnePlayerSnapshot,
    } as unknown as StatisticsQueryService);
    await expect(
      adapter3.readSeason(missingOfficialSnapshotDb.context, seasonId),
    ).rejects.toMatchObject({
      status: 503,
      code: 'DEPENDENCY_UNAVAILABLE',
    });

    // Known rollback (P2034) from snapshot() propagates for retry rather than becoming DEPENDENCY_UNAVAILABLE.
    const rollbackSnapshot = jest.fn(async () => {
      throw { code: 'P2034' };
    });
    const adapter4 = new StatisticsPublicReadService(statistics, {
      snapshot: rollbackSnapshot,
    } as unknown as StatisticsQueryService);
    await expect(adapter4.readSeason(readyDb.context, seasonId)).rejects.toEqual({ code: 'P2034' });

    // Dangling portrait pointer on a qualified player fails closed (503 DEPENDENCY_UNAVAILABLE), never silent null.
    const danglingPortraitDb = createStatsDb({
      season: {
        id: seasonId,
        state: 'OPEN',
        currentRegulationVersionId: regVersionId,
        statisticsRevision: 1n,
        statisticsBasisDigest: 'a'.repeat(64),
      },
      matches: [{ id: match1, officialReportVersionId: report1 }],
      confirmedReports: [{ id: report1, matchId: match1 }],
      freeze: {
        seasonId,
        firstOfficialReportVersionId: report1,
        rankingRegulationVersionId: regVersionId,
      },
      regulationById: completeRule,
      clubApplications: [
        approvedClubRow(clubA, groundA, id(40), id(50)),
        approvedClubRow(clubB, groundB, id(41), id(51)),
      ],
      playerRegistrations: [validRegistrationRow(id(201), id(301), playerQualified, clubA, 'P1')],
      currentOfficialReports: [
        {
          id: report1,
          matchId: match1,
          seasonId,
          state: 'CONFIRMED',
          officialSnapshot: {
            source: { reportVersionId: report1, matchId: match1, seasonId },
            teams: { home: clubA, away: clubB },
            appearances: [{ id: id(910), playerId: playerQualified, clubId: clubA.id, name: 'P1' }],
          },
        },
      ],
      players: [
        {
          id: playerQualified,
          currentPortraitId: assetQualified,
          currentPortrait: null,
        },
      ],
    });
    const qualifiedSnapshot = jest.fn(async () => ({
      seasonId,
      freshness: 'CURRENT' as const,
      statisticsRevision: '1',
      currentOfficialReportVersionIds: [report1],
      completeRegularSeason: false,
      clubRows: [],
      playerRows: [
        {
          playerId: playerQualified,
          goals: 1,
          cleanSheets: 0,
          player: { id: playerQualified, code: 'P1', fullName: 'P1' },
          clubContributions: [
            {
              clubId: clubA.id,
              club: { id: clubA.id, code: 'A', name: 'Live A', abbreviation: 'LA' },
              goals: 1,
              cleanSheets: 0,
            },
          ],
        },
      ],
      standingGroups: [],
      consequentialTieGroups: [],
      positiveScoringLeaders: [playerQualified],
      positiveCleanSheetLeaders: [],
      leadersTruncated: false,
      rankingResolutionStatus: 'NOT_REQUIRED' as const,
    }));
    const adapter5 = new StatisticsPublicReadService(statistics, {
      snapshot: qualifiedSnapshot,
    } as unknown as StatisticsQueryService);
    await expect(adapter5.readSeason(danglingPortraitDb.context, seasonId)).rejects.toMatchObject({
      status: 503,
      code: 'DEPENDENCY_UNAVAILABLE',
    });
  });

  it('preserves official report club descriptors in officialDescriptionContexts, deduplicates by full context, and rejects invalid team descriptors', async () => {
    const statistics = new SeasonStatistics();
    const clubAOfficialV1 = { id: clubA.id, name: 'CLB A Đổi Tên 1', abbreviation: 'CA1' };
    const clubAOfficialV2 = { id: clubA.id, name: 'CLB A Đổi Tên 2', abbreviation: 'CA2' };
    const clubBOfficial = { id: clubB.id, name: 'CLB B Lịch Thi Đấu', abbreviation: 'CBL' };

    const snapshot = jest.fn(async () => ({
      seasonId,
      freshness: 'CURRENT' as const,
      statisticsRevision: '2',
      currentOfficialReportVersionIds: [report1, report2],
      completeRegularSeason: false,
      clubRows: [
        {
          clubId: clubA.id,
          club: { id: clubA.id, code: 'A', name: 'LIVE MASTER A', abbreviation: 'LMA' },
          played: 2,
          wins: 2,
          draws: 0,
          losses: 0,
          goalsFor: 3,
          goalsAgainst: 0,
          goalDifference: 3,
          points: '6',
          rank: 1,
        },
        {
          clubId: clubB.id,
          club: { id: clubB.id, code: 'B', name: 'LIVE MASTER B', abbreviation: 'LMB' },
          played: 2,
          wins: 0,
          draws: 0,
          losses: 2,
          goalsFor: 0,
          goalsAgainst: 3,
          goalDifference: -3,
          points: '0',
          rank: 2,
        },
      ],
      playerRows: [
        {
          playerId: playerStatsOnly,
          goals: 2,
          cleanSheets: 0,
          player: { id: playerStatsOnly, code: 'P2', fullName: 'LIVE MASTER P2' },
          clubContributions: [
            {
              clubId: clubA.id,
              club: { id: clubA.id, code: 'A', name: 'LIVE MASTER A', abbreviation: 'LMA' },
              goals: 2,
              cleanSheets: 0,
            },
          ],
        },
      ],
      standingGroups: [
        { rank: 1, clubIds: [clubA.id] },
        { rank: 2, clubIds: [clubB.id] },
      ],
      consequentialTieGroups: [],
      positiveScoringLeaders: [playerStatsOnly],
      positiveCleanSheetLeaders: [],
      leadersTruncated: false,
      rankingResolutionStatus: 'NOT_REQUIRED' as const,
    }));

    const { context } = createStatsDb({
      season: {
        id: seasonId,
        state: 'OPEN',
        currentRegulationVersionId: regVersionId,
        statisticsRevision: 2n,
        statisticsBasisDigest: 'c'.repeat(64),
      },
      matches: [
        { id: match1, officialReportVersionId: report1 },
        { id: match2, officialReportVersionId: report2 },
      ],
      confirmedReports: [
        { id: report1, matchId: match1 },
        { id: report2, matchId: match2 },
      ],
      freeze: {
        seasonId,
        firstOfficialReportVersionId: report1,
        rankingRegulationVersionId: regVersionId,
      },
      regulationById: completeRule,
      clubApplications: [
        approvedClubRow(clubA, groundA, id(40), id(50)),
        approvedClubRow(clubB, groundB, id(41), id(51)),
      ],
      currentOfficialReports: [
        {
          id: report1,
          matchId: match1,
          seasonId,
          state: 'CONFIRMED',
          officialSnapshot: {
            source: { reportVersionId: report1, matchId: match1, seasonId },
            teams: { home: clubAOfficialV2, away: clubBOfficial },
            appearances: [
              { id: id(930), playerId: playerStatsOnly, clubId: clubA.id, name: 'Official P2' },
            ],
          },
        },
        {
          id: report2,
          matchId: match2,
          seasonId,
          state: 'CONFIRMED',
          officialSnapshot: {
            source: { reportVersionId: report2, matchId: match2, seasonId },
            teams: { home: clubAOfficialV1, away: clubBOfficial },
            appearances: [
              { id: id(931), playerId: playerStatsOnly, clubId: clubA.id, name: 'Official P2' },
            ],
          },
        },
      ],
    });

    const adapter = new StatisticsPublicReadService(statistics, {
      snapshot,
    } as unknown as StatisticsQueryService);
    const result = await adapter.readSeason(context, seasonId);

    // Standings & combined clubContributions retain the seasonal club application descriptor.
    expect(result.standings[0].club).toEqual(clubA);
    expect(result.playerStatsById.get(playerStatsOnly)!.clubContributions[0].club).toEqual(clubA);
    // Official description contexts preserve distinct official report club descriptors deterministically.
    expect(result.playerStatsById.get(playerStatsOnly)!.officialDescriptionContexts).toEqual([
      { club: clubAOfficialV1, fullName: 'Official P2' },
      { club: clubAOfficialV2, fullName: 'Official P2' },
    ]);

    // Corrupt official report team descriptor (blank abbreviation) fails closed with 503 DEPENDENCY_UNAVAILABLE.
    const invalidTeamDb = createStatsDb({
      season: {
        id: seasonId,
        state: 'OPEN',
        currentRegulationVersionId: regVersionId,
        statisticsRevision: 1n,
        statisticsBasisDigest: 'c'.repeat(64),
      },
      matches: [{ id: match1, officialReportVersionId: report1 }],
      confirmedReports: [{ id: report1, matchId: match1 }],
      freeze: {
        seasonId,
        firstOfficialReportVersionId: report1,
        rankingRegulationVersionId: regVersionId,
      },
      regulationById: completeRule,
      clubApplications: [
        approvedClubRow(clubA, groundA, id(40), id(50)),
        approvedClubRow(clubB, groundB, id(41), id(51)),
      ],
      currentOfficialReports: [
        {
          id: report1,
          matchId: match1,
          seasonId,
          state: 'CONFIRMED',
          officialSnapshot: {
            source: { reportVersionId: report1, matchId: match1, seasonId },
            teams: { home: { id: clubA.id, name: clubA.name, abbreviation: '   ' }, away: clubB },
            appearances: [
              { id: id(932), playerId: playerStatsOnly, clubId: clubA.id, name: 'Official P2' },
            ],
          },
        },
      ],
    });
    const oneReportSnapshot = jest.fn(async () => ({
      ...(await snapshot()),
      currentOfficialReportVersionIds: [report1],
    }));
    const adapterInvalidTeam = new StatisticsPublicReadService(statistics, {
      snapshot: oneReportSnapshot,
    } as unknown as StatisticsQueryService);
    await expect(
      adapterInvalidTeam.readSeason(invalidTeamDb.context, seasonId),
    ).rejects.toMatchObject({
      status: 503,
      code: 'DEPENDENCY_UNAVAILABLE',
    });
  });

  it('readStandings isolates standalone standings from player registration, catalog, and portrait failures while failing closed on invalid standings sources', async () => {
    const statistics = new SeasonStatistics();
    const standingsSnapshot = jest.fn(async () => ({
      seasonId,
      freshness: 'CURRENT' as const,
      statisticsRevision: '1',
      currentOfficialReportVersionIds: [report1],
      completeRegularSeason: false,
      clubRows: [
        {
          clubId: clubA.id,
          club: { id: clubA.id, code: 'A', name: 'LIVE MASTER A', abbreviation: 'LMA' },
          played: 1,
          wins: 1,
          draws: 0,
          losses: 0,
          goalsFor: 2,
          goalsAgainst: 0,
          goalDifference: 2,
          points: '3',
          rank: 1,
        },
      ],
      playerRows: [
        {
          playerId: playerQualified,
          goals: 2,
          cleanSheets: 0,
          player: { id: playerQualified, code: 'P1', fullName: 'P1' },
          clubContributions: [
            {
              clubId: clubA.id,
              club: { id: clubA.id, code: 'A', name: 'LIVE MASTER A', abbreviation: 'LMA' },
              goals: 2,
              cleanSheets: 0,
            },
          ],
        },
      ],
      standingGroups: [{ rank: 1, clubIds: [clubA.id] }],
      consequentialTieGroups: [],
      positiveScoringLeaders: [playerQualified],
      positiveCleanSheetLeaders: [],
      leadersTruncated: false,
      rankingResolutionStatus: 'NOT_REQUIRED' as const,
    }));

    // Unrelated player nationality catalog is missing AND qualified portrait is dangling,
    // yet standings snapshot + approved club application + confirmed report pointer are valid.
    const brokenPlayerSourcesDb = createStatsDb({
      season: {
        id: seasonId,
        state: 'OPEN',
        currentRegulationVersionId: regVersionId,
        statisticsRevision: 1n,
        statisticsBasisDigest: 'd'.repeat(64),
      },
      matches: [{ id: match1, officialReportVersionId: report1 }],
      confirmedReports: [{ id: report1, matchId: match1 }],
      freeze: {
        seasonId,
        firstOfficialReportVersionId: report1,
        rankingRegulationVersionId: regVersionId,
      },
      regulationById: completeRule,
      clubApplications: [approvedClubRow(clubA, groundA, id(40), id(50))],
      playerRegistrations: [validRegistrationRow(id(201), id(301), playerQualified, clubA, 'P1')],
      nationalities: [], // missing nationality label breaks player registry reads
      currentOfficialReports: [{ id: report1, matchId: match1 }],
      players: [
        {
          id: playerQualified,
          currentPortraitId: assetQualified,
          currentPortrait: null, // dangling portrait breaks player portrait reads
        },
      ],
    });

    const adapter = new StatisticsPublicReadService(statistics, {
      snapshot: standingsSnapshot,
    } as unknown as StatisticsQueryService);

    const standingsResult = await adapter.readStandings(brokenPlayerSourcesDb.context, seasonId);
    expect(standingsSnapshot).toHaveBeenCalledTimes(1);
    expect(standingsResult.standings).toEqual([
      {
        club: clubA,
        rank: 1,
        played: 1,
        wins: 1,
        draws: 0,
        losses: 0,
        goalsFor: 2,
        goalsAgainst: 0,
        goalDifference: 2,
        points: '3',
        sharedRank: false,
      },
    ]);
    expect(standingsResult.standingsSources).toEqual([
      { ownerId: match1, currentId: report1 },
      { ownerId: clubA.id, currentId: id(50) },
    ]);
    expect(brokenPlayerSourcesDb.playerRegistrationFindMany).not.toHaveBeenCalled();
    expect(brokenPlayerSourcesDb.positionFindMany).not.toHaveBeenCalled();
    expect(brokenPlayerSourcesDb.nationalityFindMany).not.toHaveBeenCalled();
    expect(brokenPlayerSourcesDb.playerFindMany).not.toHaveBeenCalled();

    // Required standings source failure (missing approved club label) still fails closed.
    const missingClubDb = createStatsDb({
      season: {
        id: seasonId,
        state: 'OPEN',
        currentRegulationVersionId: regVersionId,
        statisticsRevision: 1n,
        statisticsBasisDigest: 'd'.repeat(64),
      },
      matches: [{ id: match1, officialReportVersionId: report1 }],
      confirmedReports: [{ id: report1, matchId: match1 }],
      freeze: {
        seasonId,
        firstOfficialReportVersionId: report1,
        rankingRegulationVersionId: regVersionId,
      },
      regulationById: completeRule,
      clubApplications: [],
      currentOfficialReports: [{ id: report1, matchId: match1 }],
    });
    await expect(adapter.readStandings(missingClubDb.context, seasonId)).rejects.toMatchObject({
      status: 503,
      code: 'DEPENDENCY_UNAVAILABLE',
    });
  });
});
