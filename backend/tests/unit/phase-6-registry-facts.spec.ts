import {
  countDistinctSeasonalPlayersByClub,
  filterPlayerSeasonGroups,
  groupPlayerMemberships,
  PUBLIC_POSITION_CODES,
  type IncludedMembershipFact,
} from '../../src/registry-registration/public-player-membership';
import {
  loadSeasonRegistryPublicFacts,
  qualifiesForPublicMedia,
} from '../../src/registry-registration/registry-public-facts';
import type { PublicReadContext } from '../../src/platform/public-read-execution';
import { expectedLookup } from '../fixtures/phase-6-expected-results';

const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;

const seasonId = id(1);
const clubA = { id: id(10), name: 'CLB A', abbreviation: 'CLA' };
const clubB = { id: id(11), name: 'CLB B', abbreviation: 'CLB' };
const clubC = { id: id(12), name: 'CLB C', abbreviation: 'CLC' };
const groundA = { id: id(20), name: 'Sân A' };
const groundB = { id: id(21), name: 'Sân B' };
const groundC = { id: id(22), name: 'Sân C' };

const start = '2026-08-01T00:00:00.000Z';
const transfer = '2026-12-15T00:00:00.000Z';
const returnAt = '2027-02-01T00:00:00.000Z';
const beforeTransfer = '2026-12-14T23:59:59.999Z';
const afterTransfer = '2027-01-01T00:00:00.000Z';
const afterReturn = '2027-02-15T00:00:00.000Z';

const vn = { code: 'VN', label: 'Việt Nam' };
const eng = { code: 'ENG', label: 'Anh' };
const striker = { code: 'ST' as const, label: 'Tiền đạo cắm' };
const keeper = { code: 'GK' as const, label: 'Thủ môn' };

const sourceError = expect.objectContaining({ status: 503, code: 'DEPENDENCY_UNAVAILABLE' });

function makeFact(overrides: Partial<IncludedMembershipFact> = {}): IncludedMembershipFact {
  return {
    playerId: id(101),
    registrationId: id(201),
    currentVersionId: id(301),
    club: clubA,
    playingStart: start,
    playingEnd: null,
    shirtNumber: 10,
    u21: true,
    homegrownFinding: null,
    descriptor: {
      fullName: 'Trần An',
      birthDate: '2007-02-03',
      nationality: vn,
      position: striker,
    },
    ...overrides,
  };
}

function createRegistryContext(overrides?: {
  clubApplications?: unknown[];
  playerRegistrations?: unknown[];
  positions?: { code: string; vietnameseLabel: string }[];
  nationalities?: { code: string; vietnameseLabel: string }[];
  asOf?: string;
  assertLockCoverage?: jest.Mock;
}) {
  const assertLockCoverage = overrides?.assertLockCoverage ?? jest.fn();
  const forbidden = jest.fn(() => {
    throw new Error('unexpected database operation');
  });
  const clubApplication = {
    findMany: jest.fn(async () => overrides?.clubApplications ?? []),
  };
  const playerRegistration = {
    findMany: jest.fn(async () => overrides?.playerRegistrations ?? []),
  };
  const position = {
    findMany: jest.fn(
      async () =>
        overrides?.positions ?? [
          { code: 'ST', vietnameseLabel: 'Tiền đạo cắm' },
          { code: 'GK', vietnameseLabel: 'Thủ môn' },
        ],
    ),
  };
  const nationality = {
    findMany: jest.fn(
      async () =>
        overrides?.nationalities ?? [
          { code: 'VN', vietnameseLabel: 'Việt Nam' },
          { code: 'ENG', vietnameseLabel: 'Anh' },
        ],
    ),
  };
  const db = new Proxy(
    { clubApplication, playerRegistration, position, nationality },
    {
      get(target, key) {
        return Object.hasOwn(target, key) ? Reflect.get(target, key) : forbidden();
      },
    },
  );
  const context = Object.freeze({
    db,
    asOf: overrides?.asOf ?? afterTransfer,
    assertLockCoverage,
  }) as unknown as PublicReadContext;
  return { context, assertLockCoverage, clubApplication, playerRegistration, forbidden };
}

function makeApprovedClubRow(
  club: typeof clubA,
  ground: typeof groundA,
  appId: string,
  verId: string,
  coachName = 'HLV A',
) {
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
      coachName,
      officialSnapshot: {
        club: {
          id: club.id,
          code: 'MASTER_CODE',
          name: club.name,
          abbreviation: club.abbreviation,
        },
        homeStadium: { id: ground.id, code: 'STD', name: ground.name, location: 'Private addr' },
        coachName,
        representativeName: 'Private Rep',
        representativePhone: '0901234567',
        contactAddress: 'Private Street 1',
        notes: 'Internal review note',
        proposedPlayers: [{ playerId: id(999), fullName: 'Proposed Only' }],
      },
    },
  };
}

function makeRegistrationRow(params: {
  regId: string;
  versionId: string;
  playerId: string;
  club: typeof clubA;
  fullName: string;
  birthDate?: string;
  nationalityCode?: string;
  positionCode?: string;
  shirtNumber?: number;
  playingStart: string;
  playingEnd: string | null;
  u21Finding: boolean | null;
  homegrownFinding: boolean | null;
  playingDisposition: string | null;
  state?: string;
  snapshotOverride?: unknown;
}) {
  const birthDate = params.birthDate ?? (params.u21Finding ? '2007-02-03' : '1998-03-12');
  const nationalityCode = params.nationalityCode ?? 'VN';
  const positionCode = params.positionCode ?? 'ST';
  const shirtNumber = params.shirtNumber ?? 9;
  return {
    id: params.regId,
    seasonId,
    clubId: params.club.id,
    playerId: params.playerId,
    currentValidatedVersionId: params.versionId,
    currentValidatedVersion: {
      id: params.versionId,
      seasonId,
      caseId: params.regId,
      state: params.state ?? 'VALID',
      shirtNumber,
      playingStart: new Date(params.playingStart),
      playingEnd: params.playingEnd ? new Date(params.playingEnd) : null,
      u21Finding: params.u21Finding,
      homegrownFinding: params.homegrownFinding,
      playingDisposition: params.playingDisposition,
      officialSnapshot:
        params.snapshotOverride !== undefined
          ? params.snapshotOverride
          : {
              capturedAt: '2026-08-01T00:00:00.000Z',
              season: { id: seasonId, code: 'MAIN', name: 'MAIN' },
              club: {
                id: params.club.id,
                code: 'INTERNAL_CODE',
                name: params.club.name,
                abbreviation: params.club.abbreviation,
              },
              player: {
                id: params.playerId,
                code: 'P01',
                fullName: params.fullName,
                birthDate,
                nationalityCode,
                positionCode,
              },
              registration: {
                caseId: params.regId,
                versionId: params.versionId,
                versionNumber: 1,
                shirtNumber,
                playingStart: params.playingStart,
                playingEnd: params.playingEnd,
                u21Finding: params.u21Finding,
                homegrownFinding: params.homegrownFinding,
                nonHomegrownOptIn: false,
              },
              basis: {
                decisionRegulationVersionId: id(901),
                verifiedRegulationVersionId: id(901),
              },
              criteria: [{ criterion: 'HOMEGROWN_VERIFICATION', status: 'NOT_APPLICABLE' }],
            },
    },
  };
}

describe('PHASE 6 registry public facts and temporal membership (T009/T010)', () => {
  it('enforces shared season lock, parses approved club allowlists without private fields or live master fallback', async () => {
    const { context, assertLockCoverage, forbidden } = createRegistryContext({
      clubApplications: [
        makeApprovedClubRow(clubA, groundA, id(40), id(50), 'HLV A'),
        makeApprovedClubRow(clubC, groundC, id(42), id(52), 'HLV C'),
      ],
      playerRegistrations: [],
    });

    const facts = await loadSeasonRegistryPublicFacts(context, seasonId);
    expect(assertLockCoverage).toHaveBeenCalledWith([
      { kind: 'season', key: seasonId, mode: 'shared' },
    ]);
    expect(forbidden).not.toHaveBeenCalled();
    expect(facts.clubs).toEqual([
      {
        clubId: clubA.id,
        applicationId: id(40),
        currentAcceptedVersionId: id(50),
        name: 'CLB A',
        abbreviation: 'CLA',
        coach: 'HLV A',
        homeGround: groundA,
      },
      {
        clubId: clubC.id,
        applicationId: id(42),
        currentAcceptedVersionId: id(52),
        name: 'CLB C',
        abbreviation: 'CLC',
        coach: 'HLV C',
        homeGround: groundC,
      },
    ]);
    const serialized = JSON.stringify(facts.clubs);
    expect(serialized).not.toMatch(
      /Private Rep|0901234567|Private Street|Internal review|proposedPlayers|MASTER_CODE|location/,
    );
  });

  it('includes ACTIVE and ENDED_BY_CORRECTION, excludes CANCELLED_BEFORE_EFFECTIVITY and RECORDED_ERRONEOUS, and preserves internal homegrownFinding null vs false under D121', async () => {
    const p01 = id(701);
    const p02 = id(702);
    const p03 = id(703);
    const p04 = id(704);
    const p22 = id(722);
    const p23 = id(723);

    const { context } = createRegistryContext({
      clubApplications: [
        makeApprovedClubRow(clubA, groundA, id(40), id(50), 'HLV A'),
        makeApprovedClubRow(clubB, groundB, id(41), id(51), 'HLV B'),
        makeApprovedClubRow(clubC, groundC, id(42), id(52), 'HLV C'),
      ],
      playerRegistrations: [
        // P01: A1 [start, transfer) U21 with unassessed homegrownFinding = null
        makeRegistrationRow({
          regId: id(200),
          versionId: id(300),
          playerId: p01,
          club: clubA,
          fullName: 'Trần An',
          shirtNumber: 1,
          playingStart: start,
          playingEnd: transfer,
          u21Finding: true,
          homegrownFinding: null,
          playingDisposition: 'ACTIVE',
        }),
        // P01: B1 [transfer, returnAt) U21 with different approved name & literal %_
        makeRegistrationRow({
          regId: id(201),
          versionId: id(301),
          playerId: p01,
          club: clubB,
          fullName: 'Minh %_ Tú',
          shirtNumber: 9,
          playingStart: transfer,
          playingEnd: returnAt,
          u21Finding: true,
          homegrownFinding: null,
          playingDisposition: 'ACTIVE',
        }),
        // P01: A2 [returnAt, null) repeated stint at club A
        makeRegistrationRow({
          regId: id(202),
          versionId: id(302),
          playerId: p01,
          club: clubA,
          fullName: 'Trần An',
          shirtNumber: 1,
          playingStart: returnAt,
          playingEnd: null,
          u21Finding: true,
          homegrownFinding: null,
          playingDisposition: 'ACTIVE',
        }),
        // P02: future-only U21 with homegrownFinding = false (distinct from null internally)
        makeRegistrationRow({
          regId: id(203),
          versionId: id(303),
          playerId: p02,
          club: clubA,
          fullName: 'Cầu thủ P02',
          shirtNumber: 2,
          playingStart: returnAt,
          playingEnd: null,
          u21Finding: true,
          homegrownFinding: false,
          playingDisposition: 'ACTIVE',
        }),
        // P03: ENDED_BY_CORRECTION with U21 true and homegrownFinding true (must remain INCLUDED)
        makeRegistrationRow({
          regId: id(204),
          versionId: id(304),
          playerId: p03,
          club: clubA,
          fullName: 'Cầu thủ P03',
          shirtNumber: 3,
          playingStart: start,
          playingEnd: transfer,
          u21Finding: true,
          homegrownFinding: true,
          playingDisposition: 'ENDED_BY_CORRECTION',
        }),
        // P04: non-U21 control with confirmed homegrownFinding = true
        makeRegistrationRow({
          regId: id(205),
          versionId: id(305),
          playerId: p04,
          club: clubA,
          fullName: 'Cầu thủ P04',
          shirtNumber: 4,
          playingStart: start,
          playingEnd: null,
          u21Finding: false,
          homegrownFinding: true,
          playingDisposition: 'ACTIVE',
        }),
        // P22: CANCELLED_BEFORE_EFFECTIVITY -> EXCLUDED
        makeRegistrationRow({
          regId: id(222),
          versionId: id(322),
          playerId: p22,
          club: clubA,
          fullName: 'Cầu thủ P22',
          shirtNumber: 22,
          playingStart: start,
          playingEnd: null,
          u21Finding: true,
          homegrownFinding: null,
          playingDisposition: 'CANCELLED_BEFORE_EFFECTIVITY',
        }),
        // P23: RECORDED_ERRONEOUS -> EXCLUDED
        makeRegistrationRow({
          regId: id(223),
          versionId: id(323),
          playerId: p23,
          club: clubA,
          fullName: 'Cầu thủ P23',
          shirtNumber: 23,
          playingStart: start,
          playingEnd: null,
          u21Finding: true,
          homegrownFinding: null,
          playingDisposition: 'RECORDED_ERRONEOUS',
        }),
      ],
    });

    const facts = await loadSeasonRegistryPublicFacts(context, seasonId);

    // Excluded dispositions are dropped completely.
    const includedPlayerIds = [...new Set(facts.memberships.map((m) => m.playerId))];
    expect(includedPlayerIds).toEqual([p01, p02, p03, p04]);
    expect(includedPlayerIds).not.toContain(p22);
    expect(includedPlayerIds).not.toContain(p23);

    // Internal homegrownFinding preserves null vs false vs true distinctly.
    const a1Fact = facts.memberships.find((m) => m.registrationId === id(200))!;
    const p02Fact = facts.memberships.find((m) => m.registrationId === id(203))!;
    const p03Fact = facts.memberships.find((m) => m.registrationId === id(204))!;
    const p04Fact = facts.memberships.find((m) => m.registrationId === id(205))!;
    expect(a1Fact.u21).toBe(true);
    expect(a1Fact.homegrownFinding).toBeNull();
    expect(p02Fact.u21).toBe(true);
    expect(p02Fact.homegrownFinding).toBe(false);
    expect(p03Fact.u21).toBe(true);
    expect(p03Fact.homegrownFinding).toBe(true);
    expect(p04Fact.u21).toBe(false);
    expect(p04Fact.homegrownFinding).toBe(true);

    // Public projection enforces D121 allowlist: registrationCategory has ONLY { u21: boolean }.
    const groups = groupPlayerMemberships(facts.memberships, afterTransfer);
    for (const group of groups) {
      expect(group.memberships.length).toBeGreaterThanOrEqual(1);
      for (const membership of group.memberships) {
        expect(Object.keys(membership.registrationCategory)).toEqual(['u21']);
        expect(typeof membership.registrationCategory.u21).toBe('boolean');
      }
    }
    expect(JSON.stringify(groups)).not.toMatch(/homegrown|criteria|basis|nonHomegrown/);

    // Matches Phase 6 independent worked examples for categories.
    const byPlayer = new Map(groups.map((g) => [g.playerId, g]));
    expect(byPlayer.get(p01)!.memberships[0].registrationCategory).toEqual(
      expectedLookup.categories.A1,
    );
    expect(byPlayer.get(p02)!.memberships[0].registrationCategory).toEqual(
      expectedLookup.categories.P02,
    );
    expect(byPlayer.get(p03)!.memberships[0].registrationCategory).toEqual(
      expectedLookup.categories.P03,
    );
    expect(byPlayer.get(p04)!.memberships[0].registrationCategory).toEqual(
      expectedLookup.categories.P04,
    );

    // Distinct counts per club: P01 repeated stints at A count once; club C has 0; equals un-narrowed club filter.
    const counts = countDistinctSeasonalPlayersByClub(facts.memberships);
    expect(counts.get(clubA.id)).toBe(4);
    expect(counts.get(clubB.id)).toBe(1);
    expect(counts.get(clubC.id) ?? 0).toBe(0);
    expect(filterPlayerSeasonGroups(groups, { clubId: clubA.id }).length).toBe(
      counts.get(clubA.id),
    );
    expect(filterPlayerSeasonGroups(groups, { clubId: clubB.id }).length).toBe(
      counts.get(clubB.id),
    );
  });

  it('selects representative across transfer boundary [start, end), ended-only, and future-only with nextChangeAt', () => {
    const p01 = id(701);
    const p02 = id(702);
    const p03 = id(703);

    const facts: IncludedMembershipFact[] = [
      makeFact({
        playerId: p01,
        registrationId: id(200),
        currentVersionId: id(300),
        club: clubA,
        playingStart: start,
        playingEnd: transfer,
        shirtNumber: 1,
        descriptor: {
          fullName: 'Trần An',
          birthDate: '2007-02-03',
          nationality: vn,
          position: striker,
        },
      }),
      makeFact({
        playerId: p01,
        registrationId: id(201),
        currentVersionId: id(301),
        club: clubB,
        playingStart: transfer,
        playingEnd: returnAt,
        shirtNumber: 9,
        descriptor: {
          fullName: 'Minh %_ Tú',
          birthDate: '2007-02-03',
          nationality: eng,
          position: keeper,
        },
      }),
      makeFact({
        playerId: p01,
        registrationId: id(202),
        currentVersionId: id(302),
        club: clubA,
        playingStart: returnAt,
        playingEnd: null,
        shirtNumber: 1,
        descriptor: {
          fullName: 'Trần An Trở Lại',
          birthDate: '2007-02-03',
          nationality: vn,
          position: striker,
        },
      }),
      makeFact({
        playerId: p02,
        registrationId: id(203),
        currentVersionId: id(303),
        club: clubA,
        playingStart: returnAt,
        playingEnd: null,
        shirtNumber: 2,
        u21: true,
        homegrownFinding: false,
        descriptor: {
          fullName: 'Tương Lai',
          birthDate: '2007-05-01',
          nationality: vn,
          position: striker,
        },
      }),
      makeFact({
        playerId: p03,
        registrationId: id(204),
        currentVersionId: id(304),
        club: clubA,
        playingStart: start,
        playingEnd: transfer,
        shirtNumber: 3,
        u21: true,
        homegrownFinding: true,
        descriptor: {
          fullName: 'Đã Kết Thúc',
          birthDate: '2007-06-01',
          nationality: vn,
          position: striker,
        },
      }),
    ];

    // Before transfer: A1 is active
    const before = new Map(
      groupPlayerMemberships(facts, beforeTransfer).map((g) => [g.playerId, g]),
    );
    expect(before.get(p01)!.representative.fullName).toBe('Trần An');
    expect(before.get(p01)!.memberships.map((m) => m.status)).toEqual([
      'active',
      'upcoming',
      'upcoming',
    ]);
    expect(before.get(p01)!.nextChangeAt).toBe(transfer);

    // At exact transfer instant T: [start, T) ended, [T, returnAt) active -> B1 is representative!
    const atTransfer = new Map(groupPlayerMemberships(facts, transfer).map((g) => [g.playerId, g]));
    expect(atTransfer.get(p01)!.representative.fullName).toBe('Minh %_ Tú');
    expect(atTransfer.get(p01)!.representative.nationality).toEqual(eng);
    expect(atTransfer.get(p01)!.representative.position).toEqual(keeper);
    expect(atTransfer.get(p01)!.memberships.map((m) => m.status)).toEqual([
      'ended',
      'active',
      'upcoming',
    ]);
    expect(atTransfer.get(p01)!.nextChangeAt).toBe(returnAt);

    // After return: A2 is active, no further boundary -> nextChangeAt null
    const returned = new Map(
      groupPlayerMemberships(facts, afterReturn).map((g) => [g.playerId, g]),
    );
    expect(returned.get(p01)!.representative.fullName).toBe('Trần An Trở Lại');
    expect(returned.get(p01)!.memberships.map((m) => m.status)).toEqual([
      'ended',
      'ended',
      'active',
    ]);
    expect(returned.get(p01)!.nextChangeAt).toBeNull();

    // Future-only player before returnAt -> upcoming, earliest future wins, nextChangeAt = returnAt
    expect(atTransfer.get(p02)!.representative.fullName).toBe('Tương Lai');
    expect(atTransfer.get(p02)!.memberships[0].status).toBe('upcoming');
    expect(atTransfer.get(p02)!.nextChangeAt).toBe(returnAt);

    // Ended-only player at/after transfer -> ended, latest begun wins, nextChangeAt = null
    expect(atTransfer.get(p03)!.representative.fullName).toBe('Đã Kết Thúc');
    expect(atTransfer.get(p03)!.memberships[0].status).toBe('ended');
    expect(atTransfer.get(p03)!.nextChangeAt).toBeNull();
  });

  it('evaluates club and name predicates independently (A-club + B-name) and returns differing matchedNameContexts', () => {
    const p01 = id(701);
    const facts: IncludedMembershipFact[] = [
      makeFact({
        playerId: p01,
        registrationId: id(200),
        currentVersionId: id(300),
        club: clubA,
        playingStart: start,
        playingEnd: transfer,
        descriptor: {
          fullName: 'Trần An',
          birthDate: '2007-02-03',
          nationality: vn,
          position: striker,
        },
      }),
      makeFact({
        playerId: p01,
        registrationId: id(201),
        currentVersionId: id(301),
        club: clubB,
        playingStart: transfer,
        playingEnd: returnAt,
        descriptor: {
          fullName: 'Minh %_ Tú',
          birthDate: '2007-02-03',
          nationality: vn,
          position: striker,
        },
      }),
      makeFact({
        playerId: p01,
        registrationId: id(202),
        currentVersionId: id(302),
        club: clubA,
        playingStart: returnAt,
        playingEnd: null,
        descriptor: {
          fullName: 'Trần An',
          birthDate: '2007-02-03',
          nationality: vn,
          position: striker,
        },
      }),
    ];

    // Before transfer: representative is 'Trần An', club filter = A, name query = B's literal '%_' name.
    const groupsBefore = groupPlayerMemberships(facts, beforeTransfer);
    const matchedBefore = filterPlayerSeasonGroups(groupsBefore, {
      clubId: clubA.id,
      q: 'minh %_ tú',
    });
    expect(matchedBefore).toHaveLength(1);
    expect(matchedBefore[0].playerId).toBe(p01);
    expect(matchedBefore[0].representative.fullName).toBe('Trần An');
    expect(matchedBefore[0].matchedNameContexts).toEqual([
      { club: clubB, fullName: 'Minh %_ Tú', playingStart: transfer, playingEnd: returnAt },
    ]);

    // At transfer: representative is already 'Minh %_ Tú' (NOT narrowed by club A filter!) -> no differing alias needed.
    const groupsAt = groupPlayerMemberships(facts, transfer);
    const matchedAt = filterPlayerSeasonGroups(groupsAt, { clubId: clubA.id, q: '%_' });
    expect(matchedAt).toHaveLength(1);
    expect(matchedAt[0].representative.fullName).toBe('Minh %_ Tú');
    expect(matchedAt[0].matchedNameContexts).toEqual([]);

    // Accent-sensitive literal matching: unaccented 'minh %_ tu' or 'tran an' does not match.
    expect(filterPlayerSeasonGroups(groupsBefore, { q: 'tran an' })).toEqual([]);
    expect(filterPlayerSeasonGroups(groupsBefore, { q: 'minh %_ tu' })).toEqual([]);
  });

  it('uses start descending for ended, start ascending for future-only, and rejects conflicting overlaps', () => {
    const p1 = id(710);
    const p2 = id(711);
    // Ended-only with two disjoint intervals: latest begun wins.
    const endedGroups = groupPlayerMemberships(
      [
        makeFact({
          playerId: p1,
          registrationId: id(210),
          currentVersionId: id(310),
          club: clubA,
          playingStart: '2026-08-01T00:00:00.000Z',
          playingEnd: '2026-09-01T00:00:00.000Z',
          descriptor: {
            fullName: 'Earlier Ended',
            birthDate: '2007-01-01',
            nationality: vn,
            position: striker,
          },
        }),
        makeFact({
          playerId: p1,
          registrationId: id(211),
          currentVersionId: id(311),
          club: clubB,
          playingStart: '2026-10-01T00:00:00.000Z',
          playingEnd: '2026-11-01T00:00:00.000Z',
          descriptor: {
            fullName: 'Later Ended',
            birthDate: '2007-01-01',
            nationality: vn,
            position: striker,
          },
        }),
      ],
      afterTransfer,
    );
    expect(endedGroups[0].representative.fullName).toBe('Later Ended');

    // Future-only with two disjoint intervals: earliest future wins.
    const futureGroups = groupPlayerMemberships(
      [
        makeFact({
          playerId: p2,
          registrationId: id(212),
          currentVersionId: id(312),
          club: clubB,
          playingStart: '2027-04-01T00:00:00.000Z',
          playingEnd: null,
          descriptor: {
            fullName: 'Later Future',
            birthDate: '2007-01-01',
            nationality: vn,
            position: striker,
          },
        }),
        makeFact({
          playerId: p2,
          registrationId: id(213),
          currentVersionId: id(313),
          club: clubA,
          playingStart: '2027-02-01T00:00:00.000Z',
          playingEnd: '2027-03-01T00:00:00.000Z',
          descriptor: {
            fullName: 'Earlier Future',
            birthDate: '2007-01-01',
            nationality: vn,
            position: striker,
          },
        }),
      ],
      afterTransfer,
    );
    expect(futureGroups[0].representative.fullName).toBe('Earlier Future');

    // Conflicting overlap fails closed with 503 DEPENDENCY_UNAVAILABLE (never hidden by tie keys).
    expect(() =>
      groupPlayerMemberships(
        [
          makeFact({
            playerId: p1,
            registrationId: id(214),
            currentVersionId: id(314),
            club: clubA,
            playingStart: start,
            playingEnd: returnAt,
          }),
          makeFact({
            playerId: p1,
            registrationId: id(215),
            currentVersionId: id(315),
            club: clubB,
            playingStart: transfer,
            playingEnd: returnAt,
          }),
        ],
        afterTransfer,
      ),
    ).toThrow(sourceError);
  });

  it('rejects null or missing u21, unassessed non-U21, invalid intervals/shirts/positions, and corrupt snapshots', async () => {
    expect(PUBLIC_POSITION_CODES).toEqual([
      'GK',
      'LB',
      'CB',
      'RB',
      'CDM',
      'CM',
      'CAM',
      'LW',
      'LM',
      'RW',
      'RM',
      'ST',
      'CF',
    ]);

    // Pure guards (reject both null and missing u21)
    expect(() =>
      groupPlayerMemberships([makeFact({ u21: null as unknown as boolean })], afterTransfer),
    ).toThrow(sourceError);
    expect(() =>
      groupPlayerMemberships([makeFact({ u21: undefined as unknown as boolean })], afterTransfer),
    ).toThrow(sourceError);
    expect(() =>
      groupPlayerMemberships([makeFact({ u21: false, homegrownFinding: null })], afterTransfer),
    ).toThrow(sourceError);
    expect(() => groupPlayerMemberships([makeFact({ shirtNumber: 0 })], afterTransfer)).toThrow(
      sourceError,
    );
    expect(() => groupPlayerMemberships([makeFact({ shirtNumber: 100 })], afterTransfer)).toThrow(
      sourceError,
    );
    expect(() =>
      groupPlayerMemberships(
        [makeFact({ playingStart: transfer, playingEnd: transfer })],
        afterTransfer,
      ),
    ).toThrow(sourceError);
    expect(() =>
      groupPlayerMemberships(
        [
          makeFact({
            descriptor: {
              fullName: 'Test',
              birthDate: '2007-01-01',
              nationality: vn,
              position: { code: 'INVALID' as unknown as 'ST', label: 'Bad' },
            },
          }),
        ],
        afterTransfer,
      ),
    ).toThrow(sourceError);

    // Batched DB fact guards: missing u21Finding, null vs false snapshot mismatch, corrupt club snapshot
    const badNullU21 = createRegistryContext({
      clubApplications: [makeApprovedClubRow(clubA, groundA, id(40), id(50))],
      playerRegistrations: [
        makeRegistrationRow({
          regId: id(250),
          versionId: id(350),
          playerId: id(750),
          club: clubA,
          fullName: 'Bad U21',
          playingStart: start,
          playingEnd: null,
          u21Finding: null,
          homegrownFinding: null,
          playingDisposition: 'ACTIVE',
        }),
      ],
    });
    await expect(loadSeasonRegistryPublicFacts(badNullU21.context, seasonId)).rejects.toMatchObject(
      { status: 503, code: 'DEPENDENCY_UNAVAILABLE' },
    );

    const badHomegrownMismatch = createRegistryContext({
      clubApplications: [makeApprovedClubRow(clubA, groundA, id(40), id(50))],
      playerRegistrations: [
        makeRegistrationRow({
          regId: id(251),
          versionId: id(351),
          playerId: id(751),
          club: clubA,
          fullName: 'Mismatch',
          playingStart: start,
          playingEnd: null,
          u21Finding: true,
          homegrownFinding: null,
          playingDisposition: 'ACTIVE',
          snapshotOverride: {
            season: { id: seasonId },
            club: { id: clubA.id, name: clubA.name, abbreviation: clubA.abbreviation },
            player: {
              id: id(751),
              fullName: 'Mismatch',
              birthDate: '2007-01-01',
              nationalityCode: 'VN',
              positionCode: 'ST',
            },
            registration: {
              caseId: id(251),
              versionId: id(351),
              shirtNumber: 9,
              playingStart: start,
              playingEnd: null,
              u21Finding: true,
              homegrownFinding: false, // disagrees with column null!
            },
          },
        }),
      ],
    });
    await expect(
      loadSeasonRegistryPublicFacts(badHomegrownMismatch.context, seasonId),
    ).rejects.toMatchObject({ status: 503, code: 'DEPENDENCY_UNAVAILABLE' });

    const missingSnapshot = createRegistryContext({
      clubApplications: [makeApprovedClubRow(clubA, groundA, id(40), id(50))],
      playerRegistrations: [
        makeRegistrationRow({
          regId: id(252),
          versionId: id(352),
          playerId: id(752),
          club: clubA,
          fullName: 'No Snapshot',
          playingStart: start,
          playingEnd: null,
          u21Finding: true,
          homegrownFinding: null,
          playingDisposition: 'ACTIVE',
          snapshotOverride: null,
        }),
      ],
    });
    await expect(
      loadSeasonRegistryPublicFacts(missingSnapshot.context, seasonId),
    ).rejects.toMatchObject({ status: 503, code: 'DEPENDENCY_UNAVAILABLE' });

    const corruptClubSnapshot = createRegistryContext({
      clubApplications: [
        {
          ...makeApprovedClubRow(clubA, groundA, id(40), id(50)),
          currentAcceptedVersion: {
            ...makeApprovedClubRow(clubA, groundA, id(40), id(50)).currentAcceptedVersion,
            officialSnapshot: { club: { id: clubA.id, name: '   ', abbreviation: 'CLA' } },
          },
        },
      ],
    });
    await expect(
      loadSeasonRegistryPublicFacts(corruptClubSnapshot.context, seasonId),
    ).rejects.toMatchObject({ status: 503, code: 'DEPENDENCY_UNAVAILABLE' });
  });
});

it('restricts media qualification to the locked player and their seasonal clubs', async () => {
  const playerId = id(101);
  const { context, clubApplication, playerRegistration, assertLockCoverage } =
    createRegistryContext({
      clubApplications: [makeApprovedClubRow(clubA, groundA, id(40), id(50))],
      playerRegistrations: [
        makeRegistrationRow({
          regId: id(201),
          versionId: id(301),
          playerId,
          club: clubA,
          fullName: 'Trần An',
          playingStart: start,
          playingEnd: transfer,
          u21Finding: true,
          homegrownFinding: null,
          playingDisposition: 'ENDED_BY_CORRECTION',
        }),
      ],
    });
  await expect(
    qualifiesForPublicMedia(context, seasonId, { playerId, clubId: null }),
  ).resolves.toBe(true);
  expect(assertLockCoverage).toHaveBeenCalledWith([
    { kind: 'player', key: playerId, mode: 'shared' },
  ]);
  expect(playerRegistration.findMany).toHaveBeenCalledWith(
    expect.objectContaining({
      where: { seasonId, playerId, currentValidatedVersionId: { not: null } },
    }),
  );
  expect(clubApplication.findMany).toHaveBeenCalledWith(
    expect.objectContaining({
      where: { seasonId, clubId: { in: [clubA.id] }, currentAcceptedVersionId: { not: null } },
    }),
  );
});
it('checks only the approved club for a logo without loading registrations', async () => {
  const { context, clubApplication, playerRegistration } = createRegistryContext({
    clubApplications: [makeApprovedClubRow(clubA, groundA, id(40), id(50))],
  });
  await expect(
    qualifiesForPublicMedia(context, seasonId, { clubId: clubA.id, playerId: null }),
  ).resolves.toBe(true);
  expect(clubApplication.findMany).toHaveBeenCalledWith(
    expect.objectContaining({
      where: { seasonId, clubId: { in: [clubA.id] }, currentAcceptedVersionId: { not: null } },
    }),
  );
  expect(playerRegistration.findMany).not.toHaveBeenCalled();
});
