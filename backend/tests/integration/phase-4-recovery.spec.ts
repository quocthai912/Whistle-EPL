import { randomUUID } from 'node:crypto';
import { copyFile, lstat, mkdir, realpath, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, isAbsolute, join, relative, resolve } from 'node:path';
import { SESSION_COOKIE } from '../../src/identity-access/csrf.service';
import { readPublicSeasonSchedule } from '../../src/scheduling/schedule-projection';
import { prepareInitialSchedule } from '../fixtures/phase-4-initial-schedule';
import { setupPhase4SchedulingFixture } from '../fixtures/phase-4-scheduling';
import { phase3Workflows } from '../fixtures/phase-3-workflows';

type PublishedMatch = {
  id: string;
  revision: string;
  roundNumber: number;
  state: string;
  scheduleRevisionId: string;
  scheduleRevisionNumber: number;
  allocationState: string;
  scheduledAt: string | null;
  stadium: { id: string; code: string; name: string };
};

describe('PHASE 4 T038 — Scheduling rows, descriptors, pointers, audit and media recovery basis', () => {
  const fixture = setupPhase4SchedulingFixture();
  const workflows = phase3Workflows(fixture);

  async function buildFullPhase4RecoveryState() {
    const f = await prepareInitialSchedule(fixture, 4);
    await fixture
      .apiRequest(f.officer, 'post', `${f.path}/submit`, { expectedRevision: f.revision })
      .expect(200);
    const review = (await fixture.apiRequest(f.manager, 'get', f.path).expect(200)).body.data;
    await fixture
      .apiRequest(
        f.manager,
        'post',
        `${f.path}/approve`,
        {
          expectedRevision: review.revision,
          submittedVersionId: f.id,
          reviewedContentDigest: review.reviewedContentDigest,
          reviewedBasisDigest: review.currentBasisDigest,
          acknowledgedOutsideSeasonItemIds: [],
        },
        randomUUID(),
      )
      .expect(200);

    // Upload a real managed portrait asset so same-set DB + media restoration is verified together.
    const player = await workflows.player('P4_REC');
    const playerAuth = await fixture.authenticate(fixture.staff.playerMasterGrantee);
    const portraitRes = await workflows.portrait(playerAuth, player.id, player.revision);
    expect(portraitRes.status).toBe(200);
    const mediaAsset = await fixture.database.client.mediaAsset.findUniqueOrThrow({
      where: { id: portraitRes.body.data.mediaAssetId as string },
    });

    // Create a new stadium for UC14 ALLOCATE adjustment (revision 2 with new immutable descriptor snapshot).
    const newStadium = (
      await fixture
        .apiRequest(f.officer, 'post', '/stadiums', {
          code: 'S_P4_REC_ALT',
          name: 'Sân Phục Hồi Dữ Liệu',
          location: 'Manchester',
        })
        .expect(201)
    ).body.data as { id: string; code: string; name: string };

    const matches = (
      await fixture
        .apiRequest(f.officer, 'get', `/seasons/${f.seasonId}/schedule?pageSize=100`)
        .expect(200)
    ).body.data as PublishedMatch[];
    expect(matches).toHaveLength(12);

    const adjustedTarget = matches[0];
    const postponedTarget = matches[1];

    // UC14 ALLOCATE adjustment on match[0] -> revision 2 with new venue descriptor snapshot.
    const allocDraft = (
      await fixture
        .apiRequest(f.officer, 'post', `/seasons/${f.seasonId}/schedule-adjustment-requests`, {
          action: 'ALLOCATE',
          reason: 'Chuyển sân kiểm thử sao lưu và phục hồi T038.',
          items: [
            {
              matchId: adjustedTarget.id,
              expectedMatchRevision: adjustedTarget.revision,
              expectedScheduleRevisionId: adjustedTarget.scheduleRevisionId,
              proposedAt: '2026-09-18T12:00:00.000Z',
              proposedStadiumId: newStadium.id,
            },
          ],
        })
        .expect(201)
    ).body.data;
    const allocPath = `/schedule-adjustment-requests/${allocDraft.id}`;
    await fixture
      .apiRequest(f.officer, 'post', `${allocPath}/submit`, {
        versionId: allocDraft.relatedId,
        expectedRevision: allocDraft.revision,
      })
      .expect(200);
    const allocReview = (await fixture.apiRequest(f.manager, 'get', allocPath).expect(200)).body
      .data.version;
    await fixture
      .apiRequest(
        f.manager,
        'post',
        `${allocPath}/approve`,
        {
          expectedRevision: allocReview.revision,
          submittedVersionId: allocReview.id,
          reviewedContentDigest: allocReview.reviewedContentDigest,
          reviewedBasisDigest: allocReview.currentBasisDigest,
          acknowledgedOutsideSeasonItemIds: [],
          noPlayEvidence: [],
        },
        randomUUID(),
      )
      .expect(200);

    // UC14 POSTPONE adjustment on match[1] -> POSTPONED / RELEASED revision 2.
    const postDraft = (
      await fixture
        .apiRequest(f.officer, 'post', `/seasons/${f.seasonId}/schedule-adjustment-requests`, {
          action: 'POSTPONE',
          reason: 'Hoãn trận kiểm thử sao lưu và phục hồi T038.',
          items: [
            {
              matchId: postponedTarget.id,
              expectedMatchRevision: postponedTarget.revision,
              expectedScheduleRevisionId: postponedTarget.scheduleRevisionId,
            },
          ],
        })
        .expect(201)
    ).body.data;
    const postPath = `/schedule-adjustment-requests/${postDraft.id}`;
    await fixture
      .apiRequest(f.officer, 'post', `${postPath}/submit`, {
        versionId: postDraft.relatedId,
        expectedRevision: postDraft.revision,
      })
      .expect(200);
    const postReview = (await fixture.apiRequest(f.manager, 'get', postPath).expect(200)).body.data
      .version;
    await fixture
      .apiRequest(
        f.manager,
        'post',
        `${postPath}/approve`,
        {
          expectedRevision: postReview.revision,
          submittedVersionId: postReview.id,
          reviewedContentDigest: postReview.reviewedContentDigest,
          reviewedBasisDigest: postReview.currentBasisDigest,
          acknowledgedOutsideSeasonItemIds: [],
          noPlayEvidence: [],
        },
        randomUUID(),
      )
      .expect(200);

    const updatedMatches = (
      await fixture
        .apiRequest(f.officer, 'get', `/seasons/${f.seasonId}/schedule?pageSize=100`)
        .expect(200)
    ).body.data as PublishedMatch[];
    const adjustedAfter = updatedMatches.find((m) => m.id === adjustedTarget.id)!;
    const postponedAfter = updatedMatches.find((m) => m.id === postponedTarget.id)!;

    return {
      ...f,
      playerId: player.id,
      mediaAsset,
      newStadium,
      adjustedAfter,
      postponedAfter,
      playerAuth,
    };
  }

  it('preserves scheduling rows, immutable venue descriptors, current pointers, audit records and protected FK boundaries', async () => {
    const state = await buildFullPhase4RecoveryState();

    // Verify Match rows, MatchScheduleRevision counts, current pointers, and venue descriptor snapshots.
    const dbMatches = await fixture.database.client.match.findMany({
      where: { seasonId: state.seasonId },
    });
    expect(dbMatches).toHaveLength(12);
    for (const m of dbMatches) {
      expect(m.currentScheduleRevisionId).toBeTruthy();
    }

    const adjustedRevisions = await fixture.database.client.matchScheduleRevision.findMany({
      where: { matchId: state.adjustedAfter.id },
      orderBy: { number: 'asc' },
    });
    expect(adjustedRevisions).toHaveLength(2);
    expect(adjustedRevisions[1].id).toBe(state.adjustedAfter.scheduleRevisionId);
    expect(adjustedRevisions[1].allocationState).toBe('ALLOCATED');
    expect(adjustedRevisions[1].officialSnapshot).toMatchObject({
      stadium: {
        name: 'Sân Phục Hồi Dữ Liệu',
        code: 'S_P4_REC_ALT',
      },
    });

    const postponedRevisions = await fixture.database.client.matchScheduleRevision.findMany({
      where: { matchId: state.postponedAfter.id },
      orderBy: { number: 'asc' },
    });
    expect(postponedRevisions).toHaveLength(2);
    expect(postponedRevisions[1].id).toBe(state.postponedAfter.scheduleRevisionId);
    expect(postponedRevisions[1].allocationState).toBe('RELEASED');

    // Verify scheduling audit records exist and match history is intact.
    const auditCount = await fixture.database.client.auditRecord.count({
      where: {
        actionCode: {
          in: ['SCHEDULE_INITIAL_APPROVED', 'SCHEDULE_CHANGE_APPROVED'],
        },
      },
    });
    expect(auditCount).toBeGreaterThanOrEqual(3);

    // Verify public projection reflects exact current pointers.
    const pub = await readPublicSeasonSchedule(fixture.database.client, state.seasonId);
    expect(pub).toHaveLength(12);
    expect(pub.find((m) => m.id === state.adjustedAfter.id)?.stadium?.name).toBe(
      'Sân Phục Hồi Dữ Liệu',
    );
    expect(pub.find((m) => m.id === state.postponedAfter.id)?.state).toBe('POSTPONED');

    // Verify protected FK boundaries reject destructive deletion of referenced scheduling rows (FR-029).
    await expect(
      fixture.database.client.matchScheduleRevision.delete({
        where: { id: state.adjustedAfter.scheduleRevisionId },
      }),
    ).rejects.toThrow();
    await expect(
      fixture.database.client.stadium.delete({
        where: { id: state.newStadium.id },
      }),
    ).rejects.toThrow();
  }, 120000);

  if (process.env.PHASE4_RECOVERY_ROOT) {
    it('exports an isolated real HTTP scheduling, audit and media basis for the operator restore drill', async () => {
      const rawRoot = process.env.PHASE4_RECOVERY_ROOT!;
      if (!isAbsolute(rawRoot)) {
        throw new Error('PHASE4_RECOVERY_ROOT must be an absolute isolated temp directory.');
      }
      const resolvedRoot = resolve(rawRoot);
      const canonicalTmp = await realpath(tmpdir());
      const canonicalRepo = await realpath(resolve(__dirname, '../../..'));
      const norm = (p: string) => (process.platform === 'win32' ? p.toLowerCase() : p);
      const pathError = () =>
        new Error(
          'PHASE4_RECOVERY_ROOT must be a canonical temporary directory outside the application root.',
        );
      const assertIsolatedPath = (path: string, allowTmpRoot = false) => {
        const relTmp = relative(norm(canonicalTmp), norm(path));
        const relRepo = relative(norm(canonicalRepo), norm(path));
        if (
          (!relTmp && !allowTmpRoot) ||
          relTmp.startsWith('..') ||
          isAbsolute(relTmp) ||
          (!relRepo.startsWith('..') && !isAbsolute(relRepo)) ||
          path.replace(/\\/g, '/').toLowerCase().includes('/var/lib/whistle')
        ) {
          throw pathError();
        }
      };

      assertIsolatedPath(resolvedRoot);
      let ancestor = resolvedRoot;
      while (true) {
        const stat = await lstat(ancestor).catch((error: NodeJS.ErrnoException) => {
          if (error.code !== 'ENOENT') throw error;
          return undefined;
        });
        if (stat) {
          if (!stat.isDirectory() || stat.isSymbolicLink()) throw pathError();
          const canonicalAncestor = await realpath(ancestor);
          assertIsolatedPath(canonicalAncestor, true);
          if (norm(canonicalAncestor) !== norm(ancestor)) throw pathError();
          break;
        }
        ancestor = dirname(ancestor);
        assertIsolatedPath(ancestor, true);
      }
      await mkdir(resolvedRoot, { recursive: true, mode: 0o700 });
      const rootStat = await lstat(resolvedRoot);
      const canonicalRoot = await realpath(resolvedRoot);
      assertIsolatedPath(canonicalRoot);
      if (
        !rootStat.isDirectory() ||
        rootStat.isSymbolicLink() ||
        norm(canonicalRoot) !== norm(resolvedRoot)
      ) {
        throw pathError();
      }
      const root = canonicalRoot;
      await mkdir(join(root, 'media'), { recursive: true, mode: 0o700 });
      const state = await buildFullPhase4RecoveryState();
      await copyFile(
        join(fixture.mediaRoot, state.mediaAsset.objectKey),
        join(root, 'media', state.mediaAsset.objectKey),
      );
      const managerAccount = await fixture.database.client.account.findUniqueOrThrow({
        where: { id: state.manager.accountId },
      });
      const playerAccount = await fixture.database.client.account.findUniqueOrThrow({
        where: { id: state.playerAuth.accountId },
      });
      const auditCount = await fixture.database.client.auditRecord.count({
        where: {
          actionCode: {
            in: ['SCHEDULE_INITIAL_APPROVED', 'SCHEDULE_CHANGE_APPROVED'],
          },
        },
      });
      await writeFile(
        join(root, 'fixture.json'),
        JSON.stringify({
          seasonId: state.seasonId,
          scheduleVersionId: state.id,
          adjustedMatchId: state.adjustedAfter.id,
          adjustedRevisionId: state.adjustedAfter.scheduleRevisionId,
          adjustedStadiumName: 'Sân Phục Hồi Dữ Liệu',
          postponedMatchId: state.postponedAfter.id,
          postponedRevisionId: state.postponedAfter.scheduleRevisionId,
          playerId: state.playerId,
          assetId: state.mediaAsset.id,
          objectKey: state.mediaAsset.objectKey,
          checksum: state.mediaAsset.checksum,
          auditCount,
          oldCookie: `${SESSION_COOKIE}=${state.manager.token}`,
          managerLogin: {
            username: managerAccount.username,
            password: 'Synthetic phase3 credential 🦉 only',
            accountId: managerAccount.id,
          },
          playerLogin: {
            username: playerAccount.username,
            password: 'Synthetic phase3 credential 🦉 only',
            accountId: playerAccount.id,
          },
        }),
        { mode: 0o600 },
      );
    }, 120000);
  }
});
