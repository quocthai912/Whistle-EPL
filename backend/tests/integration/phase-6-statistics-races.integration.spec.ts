import type request from 'supertest';
import { SeasonStatistics } from '../../src/statistics-reporting/season-statistics.service';
import { lookupSuite, useMatchHttp } from './phase-6-integration-fixture';
import {
  pendingScorelessCorrection,
  confirmScorelessCorrection,
} from './phase-6-correction-fixture';

lookupSuite('US5 official replacement', () => {
  const { fixture, get } = useMatchHttp();
  it('keeps pending facts private and serializes a new official result with its projection', async () => {
    const {
      seasonId,
      bindings: { matches, players, clubs },
    } = await fixture.seed();
    const db = fixture.db.client;
    const base = '/seasons/' + seasonId;
    const scorers = base + '/player-statistics';
    const standings = base + '/standings';
    const before = await get(scorers).expect(200);
    const table = await get(standings).expect(200);
    const first = await get(scorers + '?pageSize=1').expect(200);
    const matchId = matches[1];
    const correction = await pendingScorelessCorrection(db, seasonId, matchId);
    const proof = await db.playerMasterCorrectionBasis.create({
      data: {
        playerId: players.P01,
        sourcePlayerRevision: 1n,
        correctedFacts: {
          schemaVersion: 1,
          before: { fullName: 'Previous' },
          after: { fullName: 'P01' },
        },
        correctionReason: 'Private evidence',
        recordedBy: correction.report.preparedBy,
      },
    });
    await db.resultEligibilityReviewCase.create({
      data: {
        seasonId,
        matchId,
        affectedReportVersionId: correction.report.id,
        playerMasterCorrectionBasisId: proof.id,
      },
    });
    const pending = await get(scorers).expect(200);
    expect(pending.body.data).toEqual(before.body.data);
    expect(pending.text).not.toMatch(/Private|evidence|review|correction/i);
    expect((await get(standings).expect(200)).body.data).toEqual(table.body.data);
    expect(pending.body.data[0]).toMatchObject({ id: players.P01, goals: 2 });
    let blocked: Promise<request.Response> | undefined;
    await fixture.db.write(
      [{ kind: 'season', key: seasonId, mode: 'exclusive' }],
      async () => {},
      async (context) => {
        const tx = context.db;
        await confirmScorelessCorrection(tx, correction);
        blocked = get(scorers).then((r) => r);
        const deadline = Date.now() + 8000;
        while (true) {
          const [lock] = await tx.$queryRaw<
            { waiting: boolean }[]
          >`SELECT EXISTS(SELECT FROM pg_locks WHERE NOT granted AND pg_backend_pid()=ANY(pg_blocking_pids(pid))) AS waiting`;
          if (lock.waiting) break;
          if (Date.now() > deadline)
            throw new Error('Reader did not wait for the official replacement');
          await new Promise((resolve) => setTimeout(resolve, 20));
        }
        await new SeasonStatistics().rebuildSeason(context, seasonId, 2n);
      },
    );
    const after = await blocked!;
    expect(after.status).toBe(200);
    expect(after.body.data).toEqual((await get(scorers).expect(200)).body.data);
    expect(after.body.data).toHaveLength(4);
    expect(after.body.data[0]).toMatchObject({
      id: players.P01,
      goals: 1,
      clubContributions: [{ club: { id: clubs.A }, goals: 1 }],
      officialDescriptionContexts: [{ club: { id: clubs.A }, fullName: 'Official P01' }],
    });
    for (const row of after.body.data) expect(row.goals).toBe(1);
    const next = await get(standings).expect(200);
    expect(next.body.data).toContainEqual(
      expect.objectContaining({
        club: expect.objectContaining({ id: clubs.B }),
        points: '1',
        draws: 1,
        goalsFor: 0,
      }),
    );
    expect((await get(scorers + '?kind=cleanSheets').expect(200)).body.data).toHaveLength(7);
    await get(scorers)
      .query({ pageSize: 1, page: 2, readBasis: first.body.meta.readBasis })
      .expect(409);
  }, 90000);
});
