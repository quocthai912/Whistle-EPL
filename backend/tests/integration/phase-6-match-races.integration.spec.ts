import type request from 'supertest';
import { lookupSuite, useMatchHttp, snapshotLookup } from './phase-6-integration-fixture';
lookupSuite('US2 public matches', () => {
  const { fixture, get } = useMatchHttp();
  it('serializes adjustment, postponement, return and current official publication with public reads', async () => {
    const {
      seasonId,
      bindings: { matches },
    } = await fixture.seed();
    const db = fixture.db.client;
    const id = matches[9];
    const list = '/seasons/' + seasonId + '/matches?pageSize=100';
    const before = await get(list).expect(200);
    const original = before.body.data[9];
    const [actor, decider] = await db.account.findMany({ take: 2 });
    const baseline = async () => [
      await db.commandReceipt.count(),
      await db.auditRecord.count(),
      await db.session.count(),
    ];
    const counts = await baseline();
    async function race(
      matchId: string,
      write: (
        tx: import('../../src/generated/prisma/client').Prisma.TransactionClient,
      ) => Promise<void>,
    ) {
      let expected: Awaited<ReturnType<typeof snapshotLookup>> | undefined;
      let pending: Promise<request.Response> | undefined;
      await fixture.db.write(
        [{ kind: 'season', key: seasonId, mode: 'exclusive' }],
        async () => {},
        async ({ db: tx }) => {
          await write(tx);
          // Capture the writer's final state before the blocked public read can proceed.
          expected = await snapshotLookup(tx);
          pending = get('/matches/' + matchId).then((r) => r);
          const deadline = Date.now() + 5000;
          while (Date.now() < deadline) {
            const [row] = await tx.$queryRaw<
              { waiting: boolean }[]
            >`SELECT EXISTS(SELECT FROM pg_locks WHERE NOT granted AND pg_backend_pid()=ANY(pg_blocking_pids(pid))) AS waiting`;
            if (row.waiting) return;
            await new Promise((resolve) => setTimeout(resolve, 20));
          }
          throw new Error('Public read did not wait for the season writer');
        },
      );
      const response = await pending!;
      expect(response.status).toBe(200);
      expect(await snapshotLookup(db)).toEqual(expected);
      expect(response.body.data).toEqual((await get('/matches/' + matchId).expect(200)).body.data);
      return response.body.data;
    }
    async function change(time: string | null) {
      const current = await db.match.findUniqueOrThrow({
        where: { id },
        include: { currentScheduleRevision: true },
      });
      const prior = current.currentScheduleRevision!;
      const proposal = await db.scheduleChangeCase.create({ data: { seasonId } });
      const version = await db.scheduleChangeVersion.create({
        data: {
          seasonId,
          caseId: proposal.id,
          versionNumber: 1,
          preparedBy: actor.id,
          action: time ? 'ALLOCATE' : 'POSTPONE',
          reason: 'Private change',
        },
      });
      await db.scheduleChangeItem.create({
        data: {
          seasonId,
          matchId: id,
          changeVersionId: version.id,
          expectedMatchRevision: current.revision,
          expectedScheduleRevisionId: prior.id,
          proposedAt: time,
          proposedStadiumId: time ? prior.stadiumId : null,
        },
      });
      await db.scheduleChangeVersion.update({
        where: { id: version.id },
        data: { state: 'PENDING', submittedAt: new Date() },
      });
      expect((await get('/matches/' + id).expect(200)).body.data.scheduledAt).toBe(
        prior.allocationState === 'ALLOCATED' ? prior.scheduledAt?.toISOString() : null,
      );
      return race(id, async (tx) => {
        await tx.scheduleChangeVersion.update({
          where: { id: version.id },
          data: { state: 'APPROVED', decidedAt: new Date(), decidedBy: decider.id },
        });
        const snapshot = prior.officialSnapshot as Record<string, object>;
        const next = await tx.matchScheduleRevision.create({
          data: {
            seasonId,
            matchId: id,
            number: prior.number + 1,
            scheduledAt: time ?? prior.scheduledAt,
            stadiumId: prior.stadiumId,
            allocationState: time ? 'ALLOCATED' : 'RELEASED',
            changeVersionId: version.id,
            officialSnapshot: JSON.parse(
              JSON.stringify({
                ...snapshot,
                source: { ...snapshot.source, changeVersionId: version.id },
              }),
            ),
          },
        });
        await tx.match.update({
          where: { id },
          data: {
            state: time ? 'NOT_STARTED' : 'POSTPONED',
            currentScheduleRevisionId: next.id,
            revision: { increment: 1 },
          },
        });
      });
    }
    const newSlot = '2027-03-01T17:00:00.000Z';
    const adjusted = await change(newSlot);
    expect(adjusted).toEqual({
      ...original,
      scheduledAt: newSlot,
      previousSchedule: { scheduledAt: original.scheduledAt, stadium: original.stadium },
    });
    await get(list + '&readBasis=' + before.body.meta.readBasis).expect(409);
    const postponed = await change(null);
    expect(postponed).toEqual({
      ...original,
      state: 'POSTPONED',
      scheduledAt: null,
      stadium: null,
      previousSchedule: { scheduledAt: newSlot, stadium: original.stadium },
    });
    expect(
      (await get(list + '&roundNumber=10&scheduledFrom=' + newSlot).expect(200)).body.data,
    ).toEqual([]);
    const returned = await change('2027-03-02T17:00:00.000Z');
    expect(returned).toEqual({
      ...original,
      scheduledAt: '2027-03-02T17:00:00.000Z',
      previousSchedule: postponed.previousSchedule,
    });
    const official = before.body.data[1];
    const { officialReportVersionId } = await db.match.findUniqueOrThrow({
      where: { id: official.id },
    });
    const report = await db.matchReportVersion.findUniqueOrThrow({
      where: { id: officialReportVersionId! },
    });
    const corrected = await db.matchReportVersion.create({
      data: {
        caseId: report.caseId,
        seasonId,
        matchId: official.id,
        versionNumber: report.versionNumber + 1,
        preparedBy: report.preparedBy,
        baseOfficialReportVersionId: report.id,
        correctionReason: 'Private correction',
        actualKickoff: report.actualKickoff,
        actualEnd: report.actualEnd,
        regulationVersionId: report.regulationVersionId,
        enteredHomeScore: 0,
        enteredAwayScore: 0,
        refereeName: report.refereeName,
        originalReportReference: report.originalReportReference,
        signatureCheckedBy: report.signatureCheckedBy,
        signatureCheckedAt: report.signatureCheckedAt,
      },
    });
    const basis = await db.matchReportScheduleBasis.findFirstOrThrow({
      where: { reportVersionId: report.id },
    });
    await db.matchReportScheduleBasis.create({ data: { ...basis, reportVersionId: corrected.id } });
    await db.matchReportVersion.update({
      where: { id: corrected.id },
      data: { state: 'PENDING', submittedAt: new Date() },
    });
    const pendingPage = await get(list).expect(200);
    expect(pendingPage.body.data[1]).toEqual(official);
    const snapshot = report.officialSnapshot as Record<string, object>;
    expect(
      await race(official.id, async (tx) => {
        await tx.matchReportVersion.update({
          where: { id: corrected.id },
          data: {
            state: 'CONFIRMED',
            decidedAt: new Date(),
            decidedBy: report.decidedBy,
            officialSnapshot: JSON.parse(
              JSON.stringify({
                ...snapshot,
                source: { ...snapshot.source, reportVersionId: corrected.id },
                appearances: [],
                goals: [],
                cards: [],
              }),
            ),
          },
        });
        await tx.match.update({
          where: { id: official.id },
          data: { officialReportVersionId: corrected.id, revision: { increment: 1 } },
        });
      }),
    ).toEqual({ ...official, officialResult: { ...official.officialResult, homeScore: 0 } });
    const after = await snapshotLookup(db);
    await get(list + '&readBasis=' + pendingPage.body.meta.readBasis).expect(409);
    await get(list).expect(200);
    expect(await snapshotLookup(db)).toEqual(after);
    expect(await baseline()).toEqual(counts);
  }, 90000);
});
