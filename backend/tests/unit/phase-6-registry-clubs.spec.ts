import type { PublicReadContext, ReadDatabase } from '../../src/platform/public-read-execution';
import { RegistryPublicReadService } from '../../src/registry-registration/registry-public-read.service';

const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const seasonId = id(1);

function makeClubApplication(
  clubId: string,
  appId: string,
  versionId: string,
  stadiumId: string,
  name: string,
  abbreviation: string,
  coachName: string,
  stadiumName: string,
) {
  return {
    id: appId,
    seasonId,
    clubId,
    currentAcceptedVersionId: versionId,
    currentAcceptedVersion: {
      id: versionId,
      seasonId,
      caseId: appId,
      state: 'APPROVED',
      homeStadiumId: stadiumId,
      coachName,
      officialSnapshot: {
        club: { id: clubId, name, abbreviation },
        coachName,
        homeStadium: { id: stadiumId, name: stadiumName },
      },
    },
  };
}

function makeRegistration(
  registrationId: string,
  versionId: string,
  clubId: string,
  playerId: string,
  clubName: string,
  clubAbbr: string,
  playingStart: string,
  playingEnd: string | null,
  u21: boolean,
  homegrownFinding: boolean | null,
  disposition: string | null = 'ACTIVE',
) {
  return {
    id: registrationId,
    seasonId,
    clubId,
    playerId,
    currentValidatedVersionId: versionId,
    currentValidatedVersion: {
      id: versionId,
      seasonId,
      caseId: registrationId,
      state: 'VALID',
      shirtNumber: 10,
      playingStart: new Date(playingStart),
      playingEnd: playingEnd ? new Date(playingEnd) : null,
      u21Finding: u21,
      homegrownFinding,
      playingDisposition: disposition,
      officialSnapshot: {
        season: { id: seasonId, code: 'MAIN', name: 'MAIN' },
        club: { id: clubId, name: clubName, abbreviation: clubAbbr },
        player: {
          id: playerId,
          fullName: 'Nguyễn Văn A',
          birthDate: '2007-05-01',
          nationalityCode: 'VN',
          positionCode: 'ST',
        },
        registration: {
          caseId: registrationId,
          versionId,
          shirtNumber: 10,
          playingStart,
          playingEnd,
          u21Finding: u21,
          homegrownFinding,
        },
      },
    },
  };
}

function createMockContext(params: {
  clubApplications: unknown[];
  playerRegistrations: unknown[];
  clubMedia: Array<{
    id: string;
    currentLogo: {
      id: string;
      width: number;
      height: number;
      contentDeletedAt: Date | null;
      unreferencedAt: Date | null;
    } | null;
  }>;
  assertLockCoverage?: jest.Mock;
}) {
  const assertLockCoverage = params.assertLockCoverage ?? jest.fn();
  const db = {
    clubApplication: { findMany: jest.fn(async () => params.clubApplications) },
    playerRegistration: { findMany: jest.fn(async () => params.playerRegistrations) },
    position: { findMany: jest.fn(async () => [{ code: 'ST', vietnameseLabel: 'Tiền đạo cắm' }]) },
    nationality: { findMany: jest.fn(async () => [{ code: 'VN', vietnameseLabel: 'Việt Nam' }]) },
    club: { findMany: jest.fn(async () => params.clubMedia) },
  };
  const context = Object.freeze({
    db,
    asOf: '2027-01-01T00:00:00.000Z',
    assertLockCoverage,
  }) as unknown as PublicReadContext;
  return { context, db, assertLockCoverage };
}

describe('RegistryPublicReadService (clubs)', () => {
  const service = new RegistryPublicReadService();

  it('sorts clubs by Vietnamese accent-sensitive collation with ascending UUID ties in both directions', async () => {
    const c1 = id(11);
    const c2 = id(12);
    const c3 = id(13);
    const apps = [
      makeClubApplication(c2, id(22), id(32), id(42), 'Song Hồng', 'SH2', 'HLV 2', 'Sân 2'),
      makeClubApplication(c1, id(21), id(31), id(41), 'Song Hồng', 'SH1', 'HLV 1', 'Sân 1'),
      makeClubApplication(c3, id(23), id(33), id(43), 'Sông Hồng', 'SH3', 'HLV 3', 'Sân 3'),
    ];
    const clubMedia = [
      { id: c1, currentLogo: null },
      { id: c2, currentLogo: null },
      { id: c3, currentLogo: null },
    ];
    const { context } = createMockContext({
      clubApplications: apps,
      playerRegistrations: [],
      clubMedia,
    });

    const asc = await service.listClubs(context, seasonId, {
      page: 1,
      pageSize: 20,
      sort: 'nameAsc',
    });
    expect(asc.rows.map((r) => r.id)).toEqual([c1, c2, c3]);

    const desc = await service.listClubs(context, seasonId, {
      page: 1,
      pageSize: 20,
      sort: 'nameDesc',
    });
    expect(desc.rows.map((r) => r.id)).toEqual([c3, c1, c2]);
  });

  it('counts distinct players across repeated stints and VALID U21 null homegrownFinding, excluding inactive dispositions', async () => {
    const clubA = id(10);
    const player1 = id(101);
    const player2 = id(102);
    const apps = [
      makeClubApplication(clubA, id(20), id(30), id(40), 'CLB A', 'CLA', 'HLV A', 'Sân A'),
    ];
    const regs = [
      makeRegistration(
        id(201),
        id(301),
        clubA,
        player1,
        'CLB A',
        'CLA',
        '2026-08-01T00:00:00.000Z',
        '2026-11-01T00:00:00.000Z',
        true,
        null,
        'ENDED_BY_CORRECTION',
      ),
      makeRegistration(
        id(202),
        id(302),
        clubA,
        player1,
        'CLB A',
        'CLA',
        '2026-11-01T00:00:00.000Z',
        null,
        true,
        null,
        'ACTIVE',
      ),
      makeRegistration(
        id(203),
        id(303),
        clubA,
        player2,
        'CLB A',
        'CLA',
        '2026-08-01T00:00:00.000Z',
        null,
        true,
        null,
        'CANCELLED_BEFORE_EFFECTIVITY',
      ),
    ];
    const { context, assertLockCoverage } = createMockContext({
      clubApplications: apps,
      playerRegistrations: regs,
      clubMedia: [{ id: clubA, currentLogo: null }],
    });

    const result = await service.listClubs(context, seasonId, {
      page: 1,
      pageSize: 20,
      sort: 'nameAsc',
    });
    expect(result.rows).toHaveLength(1);
    expect(result.rows[0].seasonalRegisteredPlayerCount).toBe(1);
    expect(result.sources).toEqual([
      { ownerId: clubA, currentId: id(30) },
      { ownerId: id(201), currentId: id(301) },
      { ownerId: id(202), currentId: id(302) },
    ]);
    expect(assertLockCoverage).toHaveBeenCalledWith([
      { kind: 'season', key: seasonId, mode: 'shared' },
    ]);
    expect(assertLockCoverage).toHaveBeenCalledWith([{ kind: 'club', key: clubA, mode: 'shared' }]);
  });

  it('nulls deleted/unreferenced logos and rejects invalid positive dimensions', async () => {
    const clubA = id(10);
    const clubB = id(11);
    const assetA = id(600);
    const assetB = id(601);
    const apps = [
      makeClubApplication(clubA, id(20), id(30), id(40), 'CLB A', 'CLA', 'HLV A', 'Sân A'),
      makeClubApplication(clubB, id(21), id(31), id(41), 'CLB B', 'CLB', 'HLV B', 'Sân B'),
    ];
    const { context } = createMockContext({
      clubApplications: apps,
      playerRegistrations: [],
      clubMedia: [
        {
          id: clubA,
          currentLogo: {
            id: assetA,
            width: 64,
            height: 64,
            contentDeletedAt: new Date('2026-12-01T00:00:00.000Z'),
            unreferencedAt: null,
          },
        },
        {
          id: clubB,
          currentLogo: {
            id: assetB,
            width: 64,
            height: 64,
            contentDeletedAt: null,
            unreferencedAt: new Date('2026-12-01T00:00:00.000Z'),
          },
        },
      ],
    });

    const result = await service.listClubs(context, seasonId, {
      page: 1,
      pageSize: 20,
      sort: 'nameAsc',
    });
    expect(result.rows.map((r) => r.logo)).toEqual([null, null]);

    const bad = createMockContext({
      clubApplications: [apps[0]],
      playerRegistrations: [],
      clubMedia: [
        {
          id: clubA,
          currentLogo: {
            id: assetA,
            width: 0,
            height: 64,
            contentDeletedAt: null,
            unreferencedAt: null,
          },
        },
      ],
    });
    await expect(service.clubDetail(bad.context, seasonId, clubA)).rejects.toMatchObject({
      status: 503,
      code: 'DEPENDENCY_UNAVAILABLE',
    });

    const live = createMockContext({
      clubApplications: [apps[0]],
      playerRegistrations: [],
      clubMedia: [
        {
          id: clubA,
          currentLogo: {
            id: assetA,
            width: 64,
            height: 64,
            contentDeletedAt: null,
            unreferencedAt: null,
          },
        },
      ],
    });
    const detail = await service.clubDetail(live.context, seasonId, clubA);
    expect(detail.logo).toEqual({
      id: assetA,
      seasonId,
      url: `/api/v1/public/seasons/${seasonId}/media/${assetA}`,
      width: 64,
      height: 64,
    });
    expect(live.assertLockCoverage).toHaveBeenCalledWith([
      { kind: 'mediaAsset', key: assetA, mode: 'shared' },
    ]);
  });

  it('discovers club and current logo locks via clubDependencies', async () => {
    const clubA = id(10);
    const clubB = id(11);
    const logoA = id(600);
    const db = {
      clubApplication: {
        findMany: jest.fn(async () => [{ clubId: clubA }, { clubId: clubB }, { clubId: clubA }]),
      },
      club: {
        findMany: jest.fn(async () => [
          { id: clubA, currentLogoId: logoA },
          { id: clubB, currentLogoId: null },
        ]),
      },
    } as unknown as ReadDatabase;

    const locks = await service.clubDependencies(db, seasonId);
    expect(locks).toEqual([
      { kind: 'club', key: clubA },
      { kind: 'mediaAsset', key: logoA },
      { kind: 'club', key: clubB },
    ]);
  });

  it('filters literal Vietnamese names and throws 404 for absent club detail', async () => {
    const clubA = id(10);
    const clubB = id(11);
    const apps = [
      makeClubApplication(clubA, id(20), id(30), id(40), 'Sông Hồng %_ FC', 'SH', 'HLV A', 'Sân A'),
      makeClubApplication(clubB, id(21), id(31), id(41), 'Song Hong FC', 'SH2', 'HLV B', 'Sân B'),
    ];
    const { context } = createMockContext({
      clubApplications: apps,
      playerRegistrations: [],
      clubMedia: [
        { id: clubA, currentLogo: null },
        { id: clubB, currentLogo: null },
      ],
    });

    const found = await service.listClubs(context, seasonId, {
      page: 1,
      pageSize: 20,
      sort: 'nameAsc',
      q: '%_',
    });
    expect(found.rows.map((r) => r.id)).toEqual([clubA]);

    await expect(service.clubDetail(context, seasonId, id(999))).rejects.toMatchObject({
      status: 404,
      code: 'NOT_FOUND',
    });
  });

  it('scopes clubDetail queries to the target club so unrelated corrupt clubs do not fail it', async () => {
    const clubA = id(10);
    const clubB = id(11);
    const appA = makeClubApplication(
      clubA,
      id(20),
      id(30),
      id(40),
      'CLB A',
      'CLA',
      'HLV A',
      'Sân A',
    );
    const appB = {
      ...makeClubApplication(clubB, id(21), id(31), id(41), 'CLB B', 'CLB', 'HLV B', 'Sân B'),
      currentAcceptedVersion: {
        ...makeClubApplication(clubB, id(21), id(31), id(41), 'CLB B', 'CLB', 'HLV B', 'Sân B')
          .currentAcceptedVersion,
        officialSnapshot: {},
      },
    };
    const assertLockCoverage = jest.fn();
    const clubAppFindMany = jest.fn(async (args: { where?: { clubId?: { in?: string[] } } }) => {
      const ids = args?.where?.clubId?.in;
      const all = [appA, appB];
      return ids ? all.filter((row) => ids.includes(row.clubId)) : all;
    });
    const regFindMany = jest.fn(async () => []);
    const db = {
      clubApplication: { findMany: clubAppFindMany },
      playerRegistration: { findMany: regFindMany },
      position: { findMany: jest.fn(async () => []) },
      nationality: { findMany: jest.fn(async () => []) },
      club: { findMany: jest.fn(async () => [{ id: clubA, currentLogo: null }]) },
    };
    const context = Object.freeze({
      db,
      asOf: '2027-01-01T00:00:00.000Z',
      assertLockCoverage,
    }) as unknown as PublicReadContext;

    const detail = await service.clubDetail(context, seasonId, clubA);
    expect(detail.id).toBe(clubA);
    expect(clubAppFindMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({ seasonId, clubId: { in: [clubA] } }),
      }),
    );
    expect(regFindMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({ seasonId, clubId: clubA }),
      }),
    );
    await expect(service.clubDetail(context, seasonId, clubB)).rejects.toMatchObject({
      status: 503,
      code: 'DEPENDENCY_UNAVAILABLE',
    });
    await expect(service.clubDetail(context, seasonId, id(999))).rejects.toMatchObject({
      status: 404,
      code: 'NOT_FOUND',
    });
    await expect(
      service.listClubs(context, seasonId, { page: 1, pageSize: 20, sort: 'nameAsc' }),
    ).rejects.toMatchObject({
      status: 503,
      code: 'DEPENDENCY_UNAVAILABLE',
    });
  });
});
