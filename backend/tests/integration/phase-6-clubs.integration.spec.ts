import { randomUUID } from 'node:crypto';
import { SecurityPrimitivesService } from '../../src/identity-access/security-primitives.service';
import { SESSION_COOKIE } from '../../src/identity-access/csrf.service';
import { expectedLookup } from '../fixtures/phase-6-expected-results';
import { lookupSuite, useMatchHttp } from './phase-6-integration-fixture';

async function snapshotClubLookup(
  db: import('../../src/generated/prisma/client').Prisma.TransactionClient,
) {
  const orderBy = { id: 'asc' } as const;
  return {
    clubs: await db.club.findMany({ orderBy }),
    clubApplications: await db.clubApplication.findMany({ orderBy }),
    clubApplicationVersions: await db.clubApplicationVersion.findMany({ orderBy }),
    playerRegistrations: await db.playerRegistration.findMany({ orderBy }),
    registrationVersions: await db.registrationVersion.findMany({ orderBy }),
    mediaAssets: await db.mediaAsset.findMany({ orderBy }),
    seasons: await db.season.findMany({ orderBy }),
    sessions: await db.session.findMany({ orderBy }),
    receipts: await db.commandReceipt.findMany({ orderBy }),
    audits: await db.auditRecord.findMany({ orderBy }),
  };
}

const allowedClubKeys = [
  'abbreviation',
  'coach',
  'homeGround',
  'id',
  'logo',
  'name',
  'seasonalRegisteredPlayerCount',
];

const clubNameCollator = new Intl.Collator('vi', { sensitivity: 'accent' });

lookupSuite('US3 public clubs', () => {
  const { fixture, get } = useMatchHttp();

  it('publishes approved seasonal clubs with distinct registered counts, zero-member clubs, media, search, pagination, and no private fields', async () => {
    const run = await fixture.seed();
    const { seasonId } = run;
    const { facts, cases } = fixture.manifest;
    const base = '/seasons/' + seasonId;
    const clubIdsByCode = run.bindings.clubs;

    const before = await snapshotClubLookup(fixture.db.client);

    // Full approved club list (pending club excluded)
    const all = await get(base + '/clubs?pageSize=100').expect(200);
    const rows = all.body.data as Array<{
      id: string;
      name: string;
      abbreviation: string;
      coach: string;
      homeGround: { id: string; name: string };
      seasonalRegisteredPlayerCount: number;
      logo: {
        id: string;
        seasonId: string;
        url: string;
        width: number;
        height: number;
      } | null;
    }>;

    expect(rows).toHaveLength(facts.clubs.length);
    expect(rows.some((row) => row.id === cases.pendingClub.id)).toBe(false);

    // Exact server-side public key allowlist & no private field leakage
    for (const row of rows) {
      expect(Object.keys(row).sort()).toEqual(allowedClubKeys);
      expect(Object.keys(row.homeGround).sort()).toEqual(['id', 'name']);
      if (row.logo) {
        expect(Object.keys(row.logo).sort()).toEqual(['height', 'id', 'seasonId', 'url', 'width']);
      }
    }
    expect(all.text).not.toMatch(
      /representative|phone|contact|address|notes|proposed|preparedBy|decidedBy|version|homegrown|applicationId|objectKey|checksum/i,
    );

    // Ordering matches Vietnamese accent-sensitive collation + ascending UUID tie-break
    const expectedOrder = [...facts.clubs]
      .sort(
        (a, b) =>
          clubNameCollator.compare(a.name, b.name) ||
          (clubIdsByCode[a.code] < clubIdsByCode[b.code]
            ? -1
            : clubIdsByCode[a.code] > clubIdsByCode[b.code]
              ? 1
              : 0),
      )
      .map((c) => clubIdsByCode[c.code]);
    expect(rows.map((r) => r.id)).toEqual(expectedOrder);

    // Discontinued master Club A retains approved seasonal snapshot name, coach, and homeGround
    const rowById = new Map(rows.map((r) => [r.id, r]));
    const clubA = rowById.get(clubIdsByCode.A)!;
    expect(clubA).toMatchObject({
      id: clubIdsByCode.A,
      name: 'CLB A',
      coach: 'HLV A',
      homeGround: { name: 'Sân A' },
      logo: null,
    });
    expect(clubA.name).not.toBe('Renamed A');

    // Independent expectedLookup.rosters distinct counts (includes VALID U21 with null homegrownFinding once; excludes cancelled/erroneous/unvalidated/stats-only)
    for (const club of facts.clubs) {
      const actual = rowById.get(clubIdsByCode[club.code])!;
      const expectedCount =
        expectedLookup.rosters[club.code as keyof typeof expectedLookup.rosters].length;
      expect(actual.seasonalRegisteredPlayerCount).toBe(expectedCount);
    }

    // Club H has 0 players yet retains approved metadata and current logo URL
    const clubH = rowById.get(clubIdsByCode.H)!;
    const logoAsset = facts.media[0];
    expect(clubH.seasonalRegisteredPlayerCount).toBe(0);
    expect(clubH.logo).toEqual({
      id: logoAsset.id,
      seasonId,
      url: '/api/v1/public/seasons/' + seasonId + '/media/' + logoAsset.id,
      width: 1,
      height: 1,
    });

    // Reverse sort
    const desc = await get(base + '/clubs?pageSize=100&sort=nameDesc').expect(200);
    expect(desc.body.data.map((r: { id: string }) => r.id)).toEqual([...expectedOrder].reverse());

    // Literal normalized q search (case-insensitive, trimmed/collapsed, no master fallback, literal % and _)
    expect(
      (await get(base + '/clubs?q=' + encodeURIComponent('  clb   a ')).expect(200)).body.data.map(
        (r: { id: string }) => r.id,
      ),
    ).toEqual([clubIdsByCode.A]);
    expect((await get(base + '/clubs?q=Renamed').expect(200)).body.data).toEqual([]);
    expect((await get(base + '/clubs?q=' + encodeURIComponent('%')).expect(200)).body.data).toEqual(
      [],
    );
    expect((await get(base + '/clubs?q=_').expect(200)).body.data).toEqual([]);

    // Pagination + readBasis traversal
    const p1 = await get(base + '/clubs?pageSize=3').expect(200);
    expect(p1.body.meta).toMatchObject({ page: 1, pageSize: 3, total: 8 });
    const p2 = await get(
      base + '/clubs?pageSize=3&page=2&readBasis=' + p1.body.meta.readBasis,
    ).expect(200);
    const p3 = await get(
      base + '/clubs?pageSize=3&page=3&readBasis=' + p1.body.meta.readBasis,
    ).expect(200);
    expect([...p1.body.data, ...p2.body.data, ...p3.body.data]).toEqual(rows);

    // Invalid params, bounds, and basis-before-bounds precedence
    await get(base + '/clubs?page=2').expect(400);
    await get(base + '/clubs?pageSize=100&page=500&readBasis=' + all.body.meta.readBasis).expect(
      400,
    );
    await get(base + '/clubs?page=500&readBasis=v1.' + '0'.repeat(64)).expect(409);
    await get(base + '/clubs?unknown=1').expect(400);
    await get(base + '/clubs?sort=bad').expect(400);
    await get('/seasons/not-a-uuid/clubs').expect(400);
    await get(base + '/clubs/not-a-uuid').expect(400);

    // Detail endpoint matches list row and exposes detail-only meta
    const detailA = await get(base + '/clubs/' + clubIdsByCode.A).expect(200);
    expect(detailA.body.data).toEqual(clubA);
    expect(detailA.body.meta).toEqual({
      asOf: expect.any(String),
      loadedAt: expect.any(String),
    });
    const detailH = await get(base + '/clubs/' + clubIdsByCode.H).expect(200);
    expect(detailH.body.data).toEqual(clubH);

    // Pending, missing, wrong-season, and unexpected detail query params
    await get(base + '/clubs/' + cases.pendingClub.id).expect(404);
    await get(base + '/clubs/aaaaaaaa-aaaa-4aaa-aaaa-aaaaaaaaaaaa').expect(404);
    await get('/seasons/' + facts.seasons[0].id + '/clubs/' + clubIdsByCode.A).expect(404);
    await get('/seasons/' + cases.missingSeason + '/clubs/' + clubIdsByCode.A).expect(404);
    await get(base + '/clubs/' + clubIdsByCode.A + '?page=1').expect(400);

    // Anonymous vs signed-in equality
    const security = new SecurityPrimitivesService();
    const tokens = security.createSessionTokens();
    const account = await fixture.db.client.account.findFirstOrThrow();
    const createdAt = await fixture.clock.now();
    await fixture.db.client.session.create({
      data: {
        id: randomUUID(),
        accountId: account.id,
        tokenHash: tokens.tokenHash,
        csrfToken: tokens.csrfToken,
        accountAuthRevision: account.authRevision,
        createdAt,
        lastActivityAt: createdAt,
        absoluteExpiresAt: security.sessionExpiry(createdAt),
      },
    });
    const cookie = SESSION_COOKIE + '=' + tokens.token;
    const beforeSigned = await snapshotClubLookup(fixture.db.client);
    const anonList = await get(base + '/clubs?pageSize=100').expect(200);
    const signedList = await get(base + '/clubs?pageSize=100')
      .set('Cookie', cookie)
      .expect(200);
    expect(signedList.body.data).toEqual(anonList.body.data);
    expect(signedList.body.meta.readBasis).toBe(anonList.body.meta.readBasis);
    expect(signedList.body.meta.total).toBe(anonList.body.meta.total);

    const anonDetail = await get(base + '/clubs/' + clubIdsByCode.A).expect(200);
    const signedDetail = await get(base + '/clubs/' + clubIdsByCode.A)
      .set('Cookie', cookie)
      .expect(200);
    expect(signedDetail.body.data).toEqual(anonDetail.body.data);

    // Zero side effects from reads
    expect(await snapshotClubLookup(fixture.db.client)).toEqual(beforeSigned);
    // Original baseline before session creation had no business writes either
    expect({ ...beforeSigned, sessions: before.sessions }).toEqual(before);

    // Corrupt source integrity takes precedence over basis mismatch (503, not 409)
    const [actor, decider] = await fixture.db.client.account.findMany({ take: 2 });
    const appA = await fixture.db.client.clubApplication.findFirstOrThrow({
      where: { seasonId, clubId: clubIdsByCode.A },
      include: { currentAcceptedVersion: true },
    });
    const prevA = appA.currentAcceptedVersion!;
    const corruptVersion = await fixture.db.client.clubApplicationVersion.create({
      data: {
        seasonId,
        caseId: appA.id,
        versionNumber: prevA.versionNumber + 1,
        versionKind: 'CORRECTION',
        preparedBy: actor.id,
        predecessorVersionId: prevA.id,
        baseAcceptedVersionId: prevA.id,
        state: 'APPROVED',
        homeStadiumId: prevA.homeStadiumId,
        coachName: prevA.coachName,
        decidedBy: decider.id,
        decidedAt: new Date(),
        approvalRegulationVersionId: prevA.approvalRegulationVersionId,
        officialSnapshot: {},
      },
    });
    await fixture.db.client.clubApplication.update({
      where: { id: appA.id },
      data: { currentAcceptedVersionId: corruptVersion.id, revision: { increment: 1 } },
    });
    const corruptList = await get(base + '/clubs?page=2&readBasis=v1.' + '0'.repeat(64)).expect(
      503,
    );
    expect(corruptList.body.error.code).toBe('DEPENDENCY_UNAVAILABLE');
    const corruptDetail = await get(base + '/clubs/' + clubIdsByCode.A).expect(503);
    expect(corruptDetail.body.error.code).toBe('DEPENDENCY_UNAVAILABLE');

    // Single-club detail isolates unrelated corrupt clubs and preserves 404 for absent clubs
    const healthyDetail = await get(base + '/clubs/' + clubIdsByCode.H).expect(200);
    expect(healthyDetail.body.data).toEqual(clubH);
    await get(base + '/clubs/' + cases.pendingClub.id).expect(404);
    await get(base + '/clubs/aaaaaaaa-aaaa-4aaa-aaaa-aaaaaaaaaaaa').expect(404);
  }, 60000);

  it('matches Vietnamese accents and literal wildcard characters in approved club names', async () => {
    const run = await fixture.seed();
    const { seasonId } = run;
    const base = '/seasons/' + seasonId;
    const clubIdsByCode = run.bindings.clubs;
    const [actor, decider] = await fixture.db.client.account.findMany({ take: 2 });

    async function renameApprovedClub(clubId: string, newName: string) {
      const app = await fixture.db.client.clubApplication.findFirstOrThrow({
        where: { seasonId, clubId },
        include: { currentAcceptedVersion: true },
      });
      const prev = app.currentAcceptedVersion!;
      const snapshot = prev.officialSnapshot as {
        club: Record<string, string | null>;
        coachName: string;
        homeStadium: Record<string, string | null>;
      };
      const next = await fixture.db.client.clubApplicationVersion.create({
        data: {
          seasonId,
          caseId: app.id,
          versionNumber: prev.versionNumber + 1,
          versionKind: 'CORRECTION',
          preparedBy: actor.id,
          predecessorVersionId: prev.id,
          baseAcceptedVersionId: prev.id,
          state: 'APPROVED',
          homeStadiumId: prev.homeStadiumId,
          coachName: prev.coachName,
          decidedBy: decider.id,
          decidedAt: new Date(),
          approvalRegulationVersionId: prev.approvalRegulationVersionId,
          officialSnapshot: {
            ...snapshot,
            club: { ...snapshot.club, name: newName },
          },
        },
      });
      await fixture.db.client.clubApplication.update({
        where: { id: app.id },
        data: { currentAcceptedVersionId: next.id, revision: { increment: 1 } },
      });
    }

    await renameApprovedClub(clubIdsByCode.B, 'Sông Hồng %_ FC');
    await renameApprovedClub(clubIdsByCode.C, 'Song Hong FC');

    // Accent-sensitive literal match
    expect(
      (await get(base + '/clubs?q=' + encodeURIComponent('Sông Hồng')).expect(200)).body.data.map(
        (r: { id: string }) => r.id,
      ),
    ).toEqual([clubIdsByCode.B]);
    expect(
      (await get(base + '/clubs?q=' + encodeURIComponent('Song Hong')).expect(200)).body.data.map(
        (r: { id: string }) => r.id,
      ),
    ).toEqual([clubIdsByCode.C]);
    expect(
      (await get(base + '/clubs?q=' + encodeURIComponent('%_')).expect(200)).body.data.map(
        (r: { id: string }) => r.id,
      ),
    ).toEqual([clubIdsByCode.B]);
  }, 60000);
});
