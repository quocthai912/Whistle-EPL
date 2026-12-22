import { createHash, randomUUID } from 'node:crypto';
import { unlink } from 'node:fs/promises';
import { join } from 'node:path';
import type request from 'supertest';
import type { Prisma } from '../../src/generated/prisma/client';
import type { LockResource } from '../../src/platform/transaction-context';
import { publishLookupImage } from '../fixtures/phase-6-media';
import { lookupSuite, useMatchHttp } from './phase-6-integration-fixture';

async function snapshotClubState(db: Prisma.TransactionClient) {
  const orderBy = { id: 'asc' } as const;
  return {
    clubs: await db.club.findMany({ orderBy }),
    clubApplications: await db.clubApplication.findMany({ orderBy }),
    clubApplicationVersions: await db.clubApplicationVersion.findMany({ orderBy }),
    playerRegistrations: await db.playerRegistration.findMany({ orderBy }),
    registrationVersions: await db.registrationVersion.findMany({ orderBy }),
    mediaAssets: await db.mediaAsset.findMany({ orderBy }),
    sessions: await db.session.findMany({ orderBy }),
    receipts: await db.commandReceipt.findMany({ orderBy }),
    audits: await db.auditRecord.findMany({ orderBy }),
  };
}

lookupSuite('US3 public club concurrency races', () => {
  const { fixture, get } = useMatchHttp();

  it('serializes club approval, D100 correction, registration count, and logo replacement/removal with public reads', async () => {
    const run = await fixture.seed();
    const { seasonId } = run;
    const clubIdsByCode = run.bindings.clubs;
    const db = fixture.db.client;
    const pendingClubId = fixture.manifest.cases.pendingClub.id;
    const listPath = '/seasons/' + seasonId + '/clubs?pageSize=100';
    const [actor, decider] = await db.account.findMany({ take: 2 });

    const baseline = async () => [
      await db.commandReceipt.count(),
      await db.auditRecord.count(),
      await db.session.count(),
    ];
    const counts = await baseline();

    async function waitForBlockedRead(tx: Prisma.TransactionClient) {
      const deadline = Date.now() + 5000;
      while (Date.now() < deadline) {
        const [row] = await tx.$queryRaw<
          { waiting: boolean }[]
        >`SELECT EXISTS(SELECT FROM pg_locks WHERE NOT granted AND pg_backend_pid()=ANY(pg_blocking_pids(pid))) AS waiting`;
        if (row.waiting) return;
        await new Promise((resolve) => setTimeout(resolve, 20));
      }
      throw new Error('Public club read did not wait for the competing writer');
    }

    async function race(
      locks: LockResource[],
      detailPath: string,
      write: (tx: Prisma.TransactionClient) => Promise<void>,
    ) {
      let expected: Awaited<ReturnType<typeof snapshotClubState>> | undefined;
      let pending: Promise<request.Response> | undefined;
      await fixture.db.write(
        locks,
        async () => {},
        async ({ db: tx }) => {
          await write(tx);
          expected = await snapshotClubState(tx);
          pending = get(detailPath).then((r) => r);
          await waitForBlockedRead(tx);
        },
      );
      const response = await pending!;
      expect(response.status).toBe(200);
      expect(await snapshotClubState(db)).toEqual(expected);
      expect(response.body.data).toEqual((await get(detailPath).expect(200)).body.data);
      return response.body.data;
    }

    const initialList = await get(listPath).expect(200);
    expect(initialList.body.data).toHaveLength(8);
    await get('/seasons/' + seasonId + '/clubs/' + pendingClubId).expect(404);

    // 1. Club application approval race under exclusive Season lock
    const clubAApp = await db.clubApplication.findFirstOrThrow({
      where: { seasonId, clubId: clubIdsByCode.A },
      include: { currentAcceptedVersion: true },
    });
    const stadium = await db.stadium.findUniqueOrThrow({
      where: { id: clubAApp.currentAcceptedVersion!.homeStadiumId! },
    });
    const pendingApp = await db.clubApplication.findFirstOrThrow({
      where: { seasonId, clubId: pendingClubId },
    });
    const pendingVersion = await db.clubApplicationVersion.findFirstOrThrow({
      where: { caseId: pendingApp.id },
    });
    const approvedClub = await race(
      [{ kind: 'season', key: seasonId, mode: 'exclusive' }],
      '/seasons/' + seasonId + '/clubs/' + pendingClubId,
      async (tx) => {
        const approvedVersion = await tx.clubApplicationVersion.create({
          data: {
            seasonId,
            caseId: pendingApp.id,
            versionNumber: pendingVersion.versionNumber + 1,
            versionKind: 'INITIAL',
            preparedBy: actor.id,
            predecessorVersionId: pendingVersion.id,
            state: 'APPROVED',
            coachName: 'HLV Pending',
            homeStadiumId: stadium.id,
            decidedBy: decider.id,
            decidedAt: new Date(),
            approvalRegulationVersionId:
              clubAApp.currentAcceptedVersion!.approvalRegulationVersionId,
            officialSnapshot: {
              club: { id: pendingClubId, name: 'Pending Approved', abbreviation: 'P6P' },
              coachName: 'HLV Pending',
              homeStadium: { id: stadium.id, name: stadium.name },
            },
          },
        });
        await tx.clubApplication.update({
          where: { id: pendingApp.id },
          data: { currentAcceptedVersionId: approvedVersion.id, revision: { increment: 1 } },
        });
      },
    );
    expect(approvedClub).toMatchObject({
      id: pendingClubId,
      name: 'Pending Approved',
      abbreviation: 'P6P',
      coach: 'HLV Pending',
      homeGround: { id: stadium.id, name: stadium.name },
      seasonalRegisteredPlayerCount: 0,
      logo: null,
    });
    await get(listPath + '&readBasis=' + initialList.body.meta.readBasis).expect(409);

    // 2. D100 descriptive correction race (pending stays private; approved updates coherently)
    const beforeCorrectionList = await get(listPath).expect(200);
    const prevClubA = clubAApp.currentAcceptedVersion!;
    const correction = await db.clubApplicationVersion.create({
      data: {
        seasonId,
        caseId: clubAApp.id,
        versionNumber: prevClubA.versionNumber + 1,
        versionKind: 'CORRECTION',
        preparedBy: actor.id,
        predecessorVersionId: prevClubA.id,
        baseAcceptedVersionId: prevClubA.id,
        state: 'PENDING_APPROVAL',
        homeStadiumId: stadium.id,
        coachName: 'HLV Mới Đính Chính',
      },
    });
    const detailClubABefore = await get(
      '/seasons/' + seasonId + '/clubs/' + clubIdsByCode.A,
    ).expect(200);
    expect(detailClubABefore.body.data.coach).toBe('HLV A');

    const correctedClubA = await race(
      [{ kind: 'season', key: seasonId, mode: 'exclusive' }],
      '/seasons/' + seasonId + '/clubs/' + clubIdsByCode.A,
      async (tx) => {
        await tx.clubApplicationVersion.update({
          where: { id: correction.id },
          data: {
            state: 'APPROVED',
            decidedBy: decider.id,
            decidedAt: new Date(),
            approvalRegulationVersionId: prevClubA.approvalRegulationVersionId,
            officialSnapshot: {
              club: { id: clubIdsByCode.A, name: 'CLB A', abbreviation: 'CLA' },
              coachName: 'HLV Mới Đính Chính',
              homeStadium: { id: stadium.id, name: stadium.name },
            },
          },
        });
        await tx.clubApplication.update({
          where: { id: clubAApp.id },
          data: { currentAcceptedVersionId: correction.id, revision: { increment: 1 } },
        });
      },
    );
    expect(correctedClubA.coach).toBe('HLV Mới Đính Chính');
    await get(listPath + '&readBasis=' + beforeCorrectionList.body.meta.readBasis).expect(409);

    // 3. Player registration & distinct count coherence race (DRAFT hidden; VALID U21 null homegrown counted once)
    const beforeRegList = await get(listPath).expect(200);
    const clubCId = clubIdsByCode.C;
    const newPlayerId = randomUUID();
    const newRegId = randomUUID();
    const newRegVersionId = randomUUID();
    const playingStart = '2026-08-01T00:00:00.000Z';
    await db.player.create({
      data: {
        id: newPlayerId,
        code: 'P6_RACE_C',
        fullName: 'Cầu thủ đua C',
        birthDate: new Date('2007-04-04'),
        nationalityCode: 'VN',
        positionCode: 'ST',
      },
    });
    await db.playerRegistration.create({
      data: { id: newRegId, seasonId, clubId: clubCId, playerId: newPlayerId },
    });
    await db.registrationVersion.create({
      data: {
        id: newRegVersionId,
        seasonId,
        caseId: newRegId,
        versionNumber: 1,
        preparedBy: actor.id,
        state: 'DRAFT',
        shirtNumber: 19,
        playingStart: new Date(playingStart),
        playingEnd: null,
        u21Finding: true,
        homegrownFinding: null,
      },
    });
    expect(
      (await get('/seasons/' + seasonId + '/clubs/' + clubCId).expect(200)).body.data
        .seasonalRegisteredPlayerCount,
    ).toBe(0);

    const clubCAfter = await race(
      [{ kind: 'season', key: seasonId, mode: 'exclusive' }],
      '/seasons/' + seasonId + '/clubs/' + clubCId,
      async (tx) => {
        await tx.registrationVersion.update({
          where: { id: newRegVersionId },
          data: {
            state: 'VALID',
            playingDisposition: 'ACTIVE',
            officialSnapshot: {
              season: { id: seasonId, code: 'MAIN', name: 'MAIN' },
              club: { id: clubCId, name: 'CLB C', abbreviation: 'CLC' },
              player: {
                id: newPlayerId,
                code: 'P6_RACE_C',
                fullName: 'Cầu thủ đua C',
                birthDate: '2007-04-04',
                nationalityCode: 'VN',
                positionCode: 'ST',
              },
              registration: {
                caseId: newRegId,
                versionId: newRegVersionId,
                versionNumber: 1,
                shirtNumber: 19,
                playingStart,
                playingEnd: null,
                u21Finding: true,
                homegrownFinding: null,
              },
            },
          },
        });
        await tx.playerRegistration.update({
          where: { id: newRegId },
          data: { currentValidatedVersionId: newRegVersionId, revision: { increment: 1 } },
        });
      },
    );
    expect(clubCAfter.seasonalRegisteredPlayerCount).toBe(1);
    await get(listPath + '&readBasis=' + beforeRegList.body.meta.readBasis).expect(409);

    // Adding two consecutive non-overlapping VALID stints for P03 at CLB B:
    // first stint raises distinct count 1 -> 2; second stint keeps distinct count at 2 while invalidating readBasis
    const clubBId = clubIdsByCode.B;
    const p03Id = run.bindings.players.P03;
    const stints = [
      { start: '2026-12-15T00:00:00.000Z', end: '2027-02-01T00:00:00.000Z' },
      { start: '2027-02-01T00:00:00.000Z', end: null },
    ];
    for (const stint of stints) {
      const beforeStintList = await get(listPath).expect(200);
      const stintRegId = randomUUID();
      const stintVerId = randomUUID();
      const clubBAfter = await race(
        [{ kind: 'season', key: seasonId, mode: 'exclusive' }],
        '/seasons/' + seasonId + '/clubs/' + clubBId,
        async (tx) => {
          await tx.playerRegistration.create({
            data: { id: stintRegId, seasonId, clubId: clubBId, playerId: p03Id },
          });
          await tx.registrationVersion.create({
            data: {
              id: stintVerId,
              seasonId,
              caseId: stintRegId,
              versionNumber: 1,
              preparedBy: actor.id,
              state: 'VALID',
              playingDisposition: 'ACTIVE',
              shirtNumber: 9,
              playingStart: new Date(stint.start),
              playingEnd: stint.end ? new Date(stint.end) : null,
              u21Finding: true,
              homegrownFinding: true,
              officialSnapshot: {
                season: { id: seasonId, code: 'MAIN', name: 'MAIN' },
                club: { id: clubBId, name: 'CLB B', abbreviation: 'CLB' },
                player: {
                  id: p03Id,
                  code: 'P03',
                  fullName: 'Cầu thủ P03',
                  birthDate: '2007-02-03',
                  nationalityCode: 'VN',
                  positionCode: 'ST',
                },
                registration: {
                  caseId: stintRegId,
                  versionId: stintVerId,
                  versionNumber: 1,
                  shirtNumber: 9,
                  playingStart: stint.start,
                  playingEnd: stint.end,
                  u21Finding: true,
                  homegrownFinding: true,
                },
              },
            },
          });
          await tx.playerRegistration.update({
            where: { id: stintRegId },
            data: { currentValidatedVersionId: stintVerId, revision: { increment: 1 } },
          });
        },
      );
      expect(clubBAfter.seasonalRegisteredPlayerCount).toBe(2);
      await get(listPath + '&readBasis=' + beforeStintList.body.meta.readBasis).expect(409);
    }

    // 4. Club logo replacement and removal races under exclusive Club + MediaAsset locks
    const clubHId = clubIdsByCode.H;
    const oldLogoId = fixture.manifest.facts.media[0].id;
    const newLogoId = randomUUID();
    const newLogoKey = newLogoId + '.webp';
    const newLogoFile = join(run.root, newLogoKey);
    await publishLookupImage(newLogoFile, fixture.mediaBytes);
    try {
      const beforeLogoList = await get(listPath).expect(200);
      const checksum = createHash('sha256').update(fixture.mediaBytes).digest('hex');
      const clubHReplaced = await race(
        [
          { kind: 'club', key: clubHId, mode: 'exclusive' },
          { kind: 'mediaAsset', key: oldLogoId, mode: 'exclusive' },
        ],
        '/seasons/' + seasonId + '/clubs/' + clubHId,
        async (tx) => {
          await tx.mediaAsset.create({
            data: {
              id: newLogoId,
              clubId: clubHId,
              objectKey: newLogoKey,
              mimeType: 'image/webp',
              byteSize: fixture.mediaBytes.length,
              width: 1,
              height: 1,
              checksum,
              storedBy: actor.id,
            },
          });
          await tx.club.update({
            where: { id: clubHId },
            data: { currentLogoId: newLogoId, revision: { increment: 1 } },
          });
          await tx.mediaAsset.update({
            where: { id: oldLogoId },
            data: { unreferencedAt: new Date() },
          });
        },
      );
      expect(clubHReplaced.logo).toEqual({
        id: newLogoId,
        seasonId,
        url: `/api/v1/public/seasons/${seasonId}/media/${newLogoId}`,
        width: 1,
        height: 1,
      });
      await get(listPath + '&readBasis=' + beforeLogoList.body.meta.readBasis).expect(409);

      const beforeRemoveList = await get(listPath).expect(200);
      const clubHRemoved = await race(
        [
          { kind: 'club', key: clubHId, mode: 'exclusive' },
          { kind: 'mediaAsset', key: newLogoId, mode: 'exclusive' },
        ],
        '/seasons/' + seasonId + '/clubs/' + clubHId,
        async (tx) => {
          await tx.club.update({
            where: { id: clubHId },
            data: { currentLogoId: null, revision: { increment: 1 } },
          });
          await tx.mediaAsset.update({
            where: { id: newLogoId },
            data: { unreferencedAt: new Date() },
          });
        },
      );
      expect(clubHRemoved.logo).toBeNull();
      await get(listPath + '&readBasis=' + beforeRemoveList.body.meta.readBasis).expect(409);
    } finally {
      await unlink(newLogoFile).catch(() => {});
    }

    expect(await baseline()).toEqual(counts);
  }, 120000);
});
