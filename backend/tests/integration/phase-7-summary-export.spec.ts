import { randomUUID } from 'node:crypto';
import { Workbook } from 'exceljs';
import type { Prisma } from '../../src/generated/prisma/client';
import { SeasonStatistics } from '../../src/statistics-reporting/season-statistics.service';
import { reportSuite } from './phase-7-suite';
import { summaryHttp, summaryReason } from './phase-7-summary-http';

const mime = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

async function readWorkbook(bytes: Buffer) {
  const wb = new Workbook();
  await wb.xlsx.load(bytes as unknown as Parameters<typeof wb.xlsx.load>[0]);
  return wb;
}

function extractVisualRows(wb: Workbook, sheetName = 'BM5.3'): unknown[][] {
  const sheet = wb.getWorksheet(sheetName);
  if (!sheet) throw new Error(`Missing worksheet ${sheetName}`);
  const rows: unknown[][] = [];
  sheet.eachRow((row) => {
    const values: unknown[] = [];
    row.eachCell({ includeEmpty: false }, (cell) => {
      if (typeof cell.value === 'object' && cell.value && 'formula' in cell.value) {
        throw new Error('Unexpected formula cell');
      }
      if (cell.isMerged && cell.master !== cell) return;
      if (cell.value === '' || cell.value === null) return;
      values.push(cell.value);
    });
    rows.push(values);
  });
  return rows;
}

function formatIsoToDisplay(iso: string) {
  return iso.split('-').reverse().join('/');
}

async function setDeterministicMatchResult(
  h: ReturnType<typeof summaryHttp>,
  params: {
    matchId: string;
    homeScore: number;
    awayScore: number;
    homeGoals: { playerId: string; clubId: string; name?: string; ownGoal?: boolean }[];
    awayGoals: { playerId: string; clubId: string; name?: string; ownGoal?: boolean }[];
    goalTypeOrdinaryId: string;
    goalTypeOwnId: string;
  },
) {
  const match = await h.db.client.match.findUniqueOrThrow({ where: { id: params.matchId } });
  const reportId = match.officialReportVersionId!;
  const report = await h.db.client.matchReportVersion.findUniqueOrThrow({
    where: { id: reportId },
  });
  const appearances = await h.db.client.appearance.findMany({
    where: { reportVersionId: reportId },
    orderBy: { id: 'asc' },
  });
  const snapshot = report.officialSnapshot as Prisma.JsonObject;
  const snapApps = (snapshot.appearances as Prisma.JsonObject[]).map((a) => ({ ...a }));

  await h.pool.query('ALTER TABLE match_report_version DISABLE TRIGGER ALL');
  await h.pool.query('ALTER TABLE appearance DISABLE TRIGGER ALL');
  await h.pool.query('ALTER TABLE goal_event DISABLE TRIGGER ALL');
  await h.pool.query('ALTER TABLE player_registration DISABLE TRIGGER ALL');
  await h.pool.query('ALTER TABLE registration_version DISABLE TRIGGER ALL');
  try {
    await h.db.client.goalEvent.deleteMany({ where: { reportVersionId: reportId } });
    await h.db.client.matchReportVersion.update({
      where: { id: reportId },
      data: { enteredHomeScore: params.homeScore, enteredAwayScore: params.awayScore },
    });

    const allGoals = [...params.homeGoals, ...params.awayGoals];
    let minute = 10;
    for (const g of allGoals) {
      let app = appearances.find((a) => a.playerId === g.playerId && a.clubId === g.clubId);
      if (!app) {
        // Create a genuine historical registration for a transferred scorer so officialAwardNames() validates playerId + clubId.
        const template =
          appearances.find((a) => a.clubId === g.clubId && a.matchPositionCode !== 'GK') ??
          appearances.find((a) => a.clubId === g.clubId)!;
        const reg = await h.db.client.playerRegistration.findFirst({
          where: { seasonId: match.seasonId, playerId: g.playerId, clubId: g.clubId },
          include: { currentValidatedVersion: true },
        });
        let regCaseId = reg?.id;
        let regVerId = reg?.currentValidatedVersionId;
        let shirtNumber = reg?.currentValidatedVersion?.shirtNumber ?? 99;
        if (!regCaseId || !regVerId) {
          const templateRegVer = await h.db.client.registrationVersion.findUniqueOrThrow({
            where: { id: template.registrationVersionId },
          });
          const newCaseId = randomUUID();
          const newVerId = randomUUID();
          const snapObj = (templateRegVer.officialSnapshot ?? {}) as Prisma.JsonObject;
          const nextPlayer =
            snapObj.player && typeof snapObj.player === 'object' && !Array.isArray(snapObj.player)
              ? { ...(snapObj.player as Prisma.JsonObject), id: g.playerId }
              : snapObj.player;
          const nextReg =
            snapObj.registration &&
            typeof snapObj.registration === 'object' &&
            !Array.isArray(snapObj.registration)
              ? {
                  ...(snapObj.registration as Prisma.JsonObject),
                  caseId: newCaseId,
                  versionId: newVerId,
                }
              : { caseId: newCaseId, versionId: newVerId };
          await h.db.client.playerRegistration.create({
            data: {
              id: newCaseId,
              seasonId: match.seasonId,
              clubId: g.clubId,
              playerId: g.playerId,
              revision: 1n,
            },
          });
          await h.db.client.registrationVersion.create({
            data: {
              id: newVerId,
              seasonId: match.seasonId,
              caseId: newCaseId,
              versionNumber: 1,
              preparedBy: templateRegVer.preparedBy,
              decidedBy: templateRegVer.decidedBy,
              verifiedBy: templateRegVer.verifiedBy,
              revision: 1n,
              state: 'VALID',
              receivedAt: templateRegVer.receivedAt,
              submittedAt: templateRegVer.submittedAt,
              decidedAt: templateRegVer.decidedAt,
              verifiedAt: templateRegVer.verifiedAt,
              shirtNumber: 99,
              playingStart: templateRegVer.playingStart,
              playingEnd: templateRegVer.playingEnd,
              u21Finding: templateRegVer.u21Finding,
              homegrownFinding: templateRegVer.homegrownFinding,
              nonHomegrownOptIn: templateRegVer.nonHomegrownOptIn,
              evidenceBranch: templateRegVer.evidenceBranch,
              qualifyingValue: templateRegVer.qualifyingValue,
              evidenceSummary: templateRegVer.evidenceSummary,
              evidenceReference: templateRegVer.evidenceReference,
              affiliatedAssociationBasis: templateRegVer.affiliatedAssociationBasis,
              receiptRegulationVersionId: templateRegVer.receiptRegulationVersionId,
              receiptTimingStatus: templateRegVer.receiptTimingStatus,
              receiptWindowId: templateRegVer.receiptWindowId,
              decisionRegulationVersionId: templateRegVer.decisionRegulationVersionId,
              playingDisposition: templateRegVer.playingDisposition,
              officialSnapshot: {
                ...snapObj,
                ...(nextPlayer ? { player: nextPlayer } : {}),
                registration: nextReg,
              } as Prisma.InputJsonObject,
            },
          });
          await h.db.client.playerRegistration.update({
            where: { id: newCaseId },
            data: { currentValidatedVersionId: newVerId },
          });
          regCaseId = newCaseId;
          regVerId = newVerId;
          shirtNumber = 99;
        }
        app = await h.db.client.appearance.create({
          data: {
            id: randomUUID(),
            reportVersionId: reportId,
            playerId: g.playerId,
            clubId: g.clubId,
            registrationCaseId: regCaseId,
            registrationVersionId: regVerId,
            shirtNumber,
            matchPositionCode: 'FW',
            recordedName: g.name ?? null,
          },
        });
        appearances.push(app);
        snapApps.push({
          id: app.id,
          playerId: app.playerId,
          clubId: app.clubId,
          registrationCaseId: app.registrationCaseId,
          registrationVersionId: app.registrationVersionId,
          shirtNumber: app.shirtNumber,
          matchPositionCode: app.matchPositionCode,
          name: g.name ?? 'Synthetic Scorer',
        });
      } else if (g.name) {
        await h.db.client.appearance.update({
          where: { id: app.id },
          data: { recordedName: g.name },
        });
        const snapRow = snapApps.find((s) => s.id === app!.id);
        if (snapRow) snapRow.name = g.name;
      }
      await h.db.client.goalEvent.create({
        data: {
          id: randomUUID(),
          reportVersionId: reportId,
          appearanceId: app.id,
          goalTypeId: g.ownGoal ? params.goalTypeOwnId : params.goalTypeOrdinaryId,
          mainMinute: minute++,
          addedMinute: 0,
        },
      });
    }
    await h.db.client.matchReportVersion.update({
      where: { id: reportId },
      data: { officialSnapshot: { ...snapshot, appearances: snapApps } },
    });
  } finally {
    await h.pool.query('ALTER TABLE registration_version ENABLE TRIGGER ALL');
    await h.pool.query('ALTER TABLE player_registration ENABLE TRIGGER ALL');
    await h.pool.query('ALTER TABLE goal_event ENABLE TRIGGER ALL');
    await h.pool.query('ALTER TABLE appearance ENABLE TRIGGER ALL');
    await h.pool.query('ALTER TABLE match_report_version ENABLE TRIGGER ALL');
  }
}

async function rebuildSeasonStats(h: ReturnType<typeof summaryHttp>) {
  const s = await h.db.client.season.findUniqueOrThrow({ where: { id: h.season.seasonId } });
  await h.db.write(
    [{ kind: 'season', key: h.season.seasonId, mode: 'exclusive' }],
    async () => {},
    (ctx) =>
      new SeasonStatistics().rebuildSeason(ctx, h.season.seasonId, s.statisticsRevision + 1n),
  );
}

reportSuite('UC22 BM5.3 summary export and reopened workbook checks (T039)', () => {
  const h = summaryHttp(['empty', 'ranking'], 4, 1);

  test('enforces exact confirmed versionId selection, rejects Draft/superseded, and blocks stale preview', async () => {
    await h.approveAllRankings();
    const draftRes = await h.createSummary('manager');
    expect(draftRes.status).toBe(201);
    const draft = draftRes.body.data;
    const v1: string = draft.id ?? draft.versionId;
    // Missing versionId -> 400; Draft -> 409.
    await h.download(h.base + '/reports/BM5.3/export', 'a'.repeat(64)).expect(400);
    await h.download(h.base + '/reports/BM5.3/export?versionId=' + v1, 'a'.repeat(64)).expect(409);

    expect((await h.actSummary(v1, 'submit', 'manager')).status).toBe(200);
    await h.download(h.base + '/reports/BM5.3/export?versionId=' + v1, 'a'.repeat(64)).expect(409);
    expect((await h.actSummary(v1, 'confirm', 'reviewer')).status).toBe(200);

    const preview = await h.get(h.base + '/reports/BM5.3?versionId=' + v1);
    expect(preview.exportable).toBe(true);
    // Stale preview key yields 409 with zero workbook bytes.
    const stale = await h
      .download(h.base + '/reports/BM5.3/export?versionId=' + v1, 'b'.repeat(64))
      .expect(409);
    expect(stale.headers['content-type']).not.toContain(mime);

    // Successor Draft and pending UC19 alone keep V1 exportable.
    const successorRes = await h.createSummary('manager', {
      predecessorVersionId: v1,
      reason: summaryReason,
    });
    expect(successorRes.status).toBe(201);
    const uc19 = await h.correction(0, 1, true);
    const ok = await h
      .download(h.base + '/reports/BM5.3/export?versionId=' + v1, preview.previewKey)
      .expect(200);
    expect(ok.headers['content-type']).toContain(mime);
    const wb = await readWorkbook(ok.body as Buffer);
    expect(wb.worksheets.map((s) => s.name)).toEqual(['BM5.3']);
    await uc19.withdraw().expect(200);
  }, 120000);

  test('preserves Report date across Vietnam midnight and allows confirmed Closed export', async () => {
    await h.approveAllRankings();
    const shiftClock = async (at: string) => {
      const date = new Date(at);
      h.setNow(date);
      await h.db.client.session.updateMany({
        data: {
          createdAt: date,
          lastActivityAt: date,
          absoluteExpiresAt: new Date(date.getTime() + 8 * 60 * 60 * 1000),
        },
      });
    };
    await shiftClock('2026-05-25T16:59:00Z'); // 25/05/2026 23:59 +07
    const draftRes = await h.createSummary('manager');
    expect(draftRes.status).toBe(201);
    const draft = draftRes.body.data;
    const v1: string = draft.id ?? draft.versionId;
    await shiftClock('2026-05-26T01:00:00Z'); // 26/05/2026
    expect((await h.actSummary(v1, 'submit', 'manager')).status).toBe(200);
    await shiftClock('2026-05-28T03:00:00Z'); // 28/05/2026
    expect((await h.actSummary(v1, 'confirm', 'reviewer')).status).toBe(200);
    await h.pool.query("UPDATE season SET state='CLOSED' WHERE id=$1", [h.season.seasonId]);
    await shiftClock('2026-08-15T00:00:00Z'); // 15/08/2026
    const preview = await h.get(h.base + '/reports/BM5.3?versionId=' + v1);
    expect(preview.date).toBe('2026-05-25');
    const res = await h
      .download(h.base + '/reports/BM5.3/export?versionId=' + v1, preview.previewKey)
      .expect(200);
    const wb = await readWorkbook(res.body as Buffer);
    const rows = extractVisualRows(wb);
    expect(rows[2]).toEqual(['Ngày lập báo cáo', '25/05/2026']);
    expect(rows.flat().join(' ')).not.toContain(v1);
  }, 120000);

  test('equal-total correction makes V1 historical and exports only confirmed V2', async () => {
    await h.approveAllRankings();
    const v1 = await h.createAndConfirm();
    await h.correct(0, 1, true);
    const p1 = await h.get(h.base + '/reports/BM5.3?versionId=' + v1.versionId);
    expect(p1.exportable).toBe(false);
    await h
      .download(h.base + '/reports/BM5.3/export?versionId=' + v1.versionId, p1.previewKey)
      .expect(409);

    const v2 = await h.createAndConfirm('manager', 'reviewer', {
      predecessorVersionId: v1.versionId,
      reason: summaryReason,
    });
    const p2 = await h.get(h.base + '/reports/BM5.3?versionId=' + v2.versionId);
    expect(p2.exportable).toBe(true);
    await h
      .download(h.base + '/reports/BM5.3/export?versionId=' + v1.versionId, p1.previewKey)
      .expect(409);
    await h
      .download(h.base + '/reports/BM5.3/export?versionId=' + v2.versionId, p2.previewKey)
      .expect(200);
  }, 120000);
});

reportSuite('UC22 BM5.3 R=0 shared podium, own-goal-only absence workbook check (S05)', () => {
  const h = summaryHttp(['ranking'], 4, 0, { qualificationCount: 1, relegationCount: 0 });

  test('reconciles snapshot, preview, and reopened XLSX cell-by-cell against independent expected table', async () => {
    const seasonRow = await h.db.client.season.findUniqueOrThrow({
      where: { id: h.season.seasonId },
    });
    const apps = await h.db.client.clubApplication.findMany({
      where: { seasonId: h.season.seasonId, currentAcceptedVersionId: { not: null } },
      include: { club: true },
    });
    const clubs = apps.map((a) => a.club).sort((a, b) => (a.code < b.code ? -1 : 1));
    expect(clubs).toHaveLength(4);
    const [c0, c1, c2, c3] = clubs;
    const rankOf = new Map([
      [c0.id, 0],
      [c1.id, 1],
      [c2.id, 2],
      [c3.id, 3],
    ]);
    const ownGoalType = await h.db.client.goalType.findFirstOrThrow({
      where: { regulationVersionId: seasonRow.currentRegulationVersionId!, isOwnGoal: true },
    });
    const ordinaryGoalType = await h.db.client.goalType.findFirstOrThrow({
      where: { regulationVersionId: seasonRow.currentRegulationVersionId!, isOwnGoal: false },
    });

    // Assign exact deterministic scores:
    // c0 wins all 6 (1-0) -> 18 pts (Rank 1)
    // c1 vs c2 draw both (0-0), both beat c3 (1-0) -> 8 pts each, 2-2 HS 0 (Shared Rank 2)
    // c3 loses all 6 (0-1) -> 0 pts (Rank 4)
    // Skipped Rank 3. R = 0. All 10 goals are own goals -> Top Scorer absent.
    // c0 keeper keeps 6 clean sheets -> Golden Glove leader.
    const matches = await h.db.client.match.findMany({ where: { seasonId: h.season.seasonId } });
    for (const m of matches) {
      const hr = rankOf.get(m.homeClubId)!;
      const ar = rankOf.get(m.awayClubId)!;
      const isC1C2Draw = (hr === 1 && ar === 2) || (hr === 2 && ar === 1);
      const homeScore = isC1C2Draw ? 0 : hr < ar ? 1 : 0;
      const awayScore = isC1C2Draw ? 0 : ar < hr ? 1 : 0;
      const reportId = m.officialReportVersionId!;
      const matchApps = await h.db.client.appearance.findMany({
        where: { reportVersionId: reportId },
      });
      const homeConcedingApp =
        matchApps.find((a) => a.clubId === m.homeClubId && a.matchPositionCode !== 'GK') ??
        matchApps.find((a) => a.clubId === m.homeClubId)!;
      const awayConcedingApp =
        matchApps.find((a) => a.clubId === m.awayClubId && a.matchPositionCode !== 'GK') ??
        matchApps.find((a) => a.clubId === m.awayClubId)!;
      await setDeterministicMatchResult(h, {
        matchId: m.id,
        homeScore,
        awayScore,
        homeGoals:
          homeScore === 1
            ? [{ playerId: awayConcedingApp.playerId, clubId: m.awayClubId, ownGoal: true }]
            : [],
        awayGoals:
          awayScore === 1
            ? [{ playerId: homeConcedingApp.playerId, clubId: m.homeClubId, ownGoal: true }]
            : [],
        goalTypeOrdinaryId: ordinaryGoalType.id,
        goalTypeOwnId: ownGoalType.id,
      });
    }
    await rebuildSeasonStats(h);
    // Find c0's recorded goalkeeper name independently.
    const c0Match = matches.find((m) => m.homeClubId === c0.id)!;
    const c0Report = await h.db.client.matchReportVersion.findUniqueOrThrow({
      where: { id: c0Match.officialReportVersionId! },
    });
    const c0GkApp = await h.db.client.appearance.findFirstOrThrow({
      where: {
        reportVersionId: c0Report.id,
        clubId: c0.id,
        matchPositionCode: 'GK',
      },
    });
    const c0GkSnap = (
      (c0Report.officialSnapshot as Prisma.JsonObject).appearances as Prisma.JsonObject[]
    ).find((a) => a.id === c0GkApp.id)!;
    const expectedGkName = String(c0GkSnap.name);

    await h.approveAllRankings();
    const confirmed = await h.createAndConfirm();
    const stored = await h.db.client.seasonSummaryVersion.findUniqueOrThrow({
      where: { id: confirmed.versionId },
    });
    const preview = await h.get(h.base + '/reports/BM5.3?versionId=' + confirmed.versionId);
    const res = await h
      .download(
        h.base + '/reports/BM5.3/export?versionId=' + confirmed.versionId,
        preview.previewKey,
      )
      .expect(200);
    const wb = await readWorkbook(res.body as Buffer);
    const actualRows = extractVisualRows(wb);
    const expectedDate = stored.reportDate!.toISOString().slice(0, 10);

    // Independent expected BM5.3 rows (NOT derived from preview).
    const expectedRows = [
      ['Tổng kết mùa giải'],
      ['Mùa giải', seasonRow.name],
      ['Ngày lập báo cáo', formatIsoToDisplay(expectedDate)],
      ['Danh hiệu đội bóng'],
      ['Hạng mục', 'Số lượng', 'Câu lạc bộ', 'Ghi chú'],
      ['Vô địch', 1, c0.name],
      ['Á quân', 2, `${c1.name}\n${c2.name}`, 'Đồng hạng'],
      ['Hạng ba', 0, 'Không có', 'Bỏ qua thứ hạng'],
      ['Đội xuống hạng'],
      ['STT', 'Thứ hạng', 'Tên đội'],
      ['Không có'],
      ['Vua phá lưới'],
      ['STT', 'Số bàn thắng', 'Tên cầu thủ', 'Câu lạc bộ'],
      ['Không có'],
      ['Găng tay vàng'],
      ['STT', 'Số trận giữ sạch lưới', 'Tên cầu thủ', 'Câu lạc bộ'],
      [1, 6, expectedGkName, c0.name],
      ['Tổng số bàn thắng toàn giải', 10],
    ];

    expect(actualRows).toEqual(expectedRows);
    expect(preview.content.podium).toEqual([
      {
        position: 1,
        label: 'Vô địch',
        clubs: [{ clubId: c0.id, name: c0.name }],
        absenceLabel: null,
      },
      {
        position: 2,
        label: 'Á quân',
        clubs: [
          { clubId: c1.id, name: c1.name },
          { clubId: c2.id, name: c2.name },
        ],
        absenceLabel: null,
      },
      { position: 3, label: 'Hạng ba', clubs: [], absenceLabel: 'Không có' },
    ]);
    expect(preview.content.relegated).toEqual([]);
    expect(preview.content.relegatedAbsence).toBe('Không có');
    expect(preview.content.topScorer).toEqual({
      value: null,
      recipients: [],
      absenceLabel: 'Không có',
    });
    expect(preview.content.goldenGlove).toEqual({
      value: 6,
      recipients: [
        { playerId: c0GkApp.playerId, contexts: [{ name: expectedGkName, club: c0.name }] },
      ],
      absenceLabel: null,
    });
    expect(preview.content.totalCompetitionGoals).toBe(10);
    // Stored snapshot content matches preview content identically.
    expect((stored.sourceSnapshot as { content: unknown }).content).toEqual(preview.content);
  }, 120000);
});

reportSuite(
  'UC22 BM5.3 Golden Glove absence and S07 multi-name/multi-club award pairing (S05/S07)',
  () => {
    const h = summaryHttp(['ranking'], 4, 0, { qualificationCount: 1, relegationCount: 1 });

    test('reconciles distinct podium, R=1, Golden Glove absence, and opposite-ordered (name, club) pairings', async () => {
      const seasonRow = await h.db.client.season.findUniqueOrThrow({
        where: { id: h.season.seasonId },
      });
      const apps = await h.db.client.clubApplication.findMany({
        where: { seasonId: h.season.seasonId, currentAcceptedVersionId: { not: null } },
        include: { club: true },
      });
      const clubs = apps.map((a) => a.club).sort((a, b) => (a.name < b.name ? -1 : 1));
      expect(clubs).toHaveLength(4);
      const [clubA, clubB, clubC, clubD] = clubs;
      const rankOf = new Map([
        [clubA.id, 0],
        [clubB.id, 1],
        [clubC.id, 2],
        [clubD.id, 3],
      ]);
      const ownGoalType = await h.db.client.goalType.findFirstOrThrow({
        where: { regulationVersionId: seasonRow.currentRegulationVersionId!, isOwnGoal: true },
      });
      const ordinaryGoalType = await h.db.client.goalType.findFirstOrThrow({
        where: { regulationVersionId: seasonRow.currentRegulationVersionId!, isOwnGoal: false },
      });

      // Pick two distinct players:
      // - pMulti scores 3 for clubA as "Nguyễn Văn B" and 2 for clubB as "Nguyễn Văn A" (total 5)
      // - pNamesake scores 5 for clubC as "Nguyễn Văn A" (total 5)
      const allMatches = await h.db.client.match.findMany({
        where: { seasonId: h.season.seasonId },
        orderBy: { id: 'asc' },
      });
      const matchClubA = allMatches.find(
        (m) => m.homeClubId === clubA.id && m.awayClubId === clubB.id,
      )!;
      const matchClubB = allMatches.find(
        (m) => m.homeClubId === clubB.id && m.awayClubId === clubC.id,
      )!;
      const matchClubC = allMatches.find(
        (m) => m.homeClubId === clubC.id && m.awayClubId === clubD.id,
      )!;
      const pMultiApp = await h.db.client.appearance.findFirstOrThrow({
        where: {
          reportVersionId: matchClubA.officialReportVersionId!,
          clubId: clubA.id,
          matchPositionCode: { not: 'GK' },
        },
      });
      const pNamesakeApp = await h.db.client.appearance.findFirstOrThrow({
        where: {
          reportVersionId: matchClubC.officialReportVersionId!,
          clubId: clubC.id,
          matchPositionCode: { not: 'GK' },
        },
      });
      const pMultiId = pMultiApp.playerId;
      const pNamesakeId = pNamesakeApp.playerId;
      expect(pMultiId).not.toBe(pNamesakeId);

      // Every match ends 2-1 (or 3-1 for clubA vs clubB so pMulti gets 3 goals in one game) -> ZERO clean sheets!
      // Standings: clubA (18 pts, 13-6), clubB (12 pts, 10-9), clubC (6 pts, 8-10), clubD (0 pts, 6-12) -> total = 37 goals.
      for (const m of allMatches) {
        const hr = rankOf.get(m.homeClubId)!;
        const ar = rankOf.get(m.awayClubId)!;
        const isSpecialAB = m.id === matchClubA.id;
        const homeScore = isSpecialAB ? 3 : hr < ar ? 2 : 1;
        const awayScore = isSpecialAB ? 1 : ar < hr ? 2 : 1;
        const matchApps = await h.db.client.appearance.findMany({
          where: { reportVersionId: m.officialReportVersionId! },
        });
        const homeOut =
          matchApps.find((a) => a.clubId === m.homeClubId && a.matchPositionCode !== 'GK') ??
          matchApps.find((a) => a.clubId === m.homeClubId)!;
        const awayOut =
          matchApps.find((a) => a.clubId === m.awayClubId && a.matchPositionCode !== 'GK') ??
          matchApps.find((a) => a.clubId === m.awayClubId)!;

        let homeGoals: { playerId: string; clubId: string; name?: string; ownGoal?: boolean }[];
        let awayGoals: { playerId: string; clubId: string; name?: string; ownGoal?: boolean }[];

        if (m.id === matchClubA.id) {
          // pMulti scores 3 for clubA as "Nguyễn Văn B"; away scores 1 own goal to keep non-scorer totals <= 2.
          homeGoals = [
            { playerId: pMultiId, clubId: clubA.id, name: 'Nguyễn Văn B' },
            { playerId: pMultiId, clubId: clubA.id, name: 'Nguyễn Văn B' },
            { playerId: pMultiId, clubId: clubA.id, name: 'Nguyễn Văn B' },
          ];
          awayGoals = [{ playerId: homeOut.playerId, clubId: m.homeClubId, ownGoal: true }];
        } else if (m.id === matchClubB.id) {
          // pMulti scores 2 for clubB as "Nguyễn Văn A" (opposite alphabetical order to clubA < clubB!).
          homeGoals = [
            { playerId: pMultiId, clubId: clubB.id, name: 'Nguyễn Văn A' },
            { playerId: pMultiId, clubId: clubB.id, name: 'Nguyễn Văn A' },
          ];
          awayGoals = [{ playerId: homeOut.playerId, clubId: m.homeClubId, ownGoal: true }];
        } else if (m.id === matchClubC.id) {
          // pNamesake scores 2 for clubC as "Nguyễn Văn A".
          homeGoals = [
            { playerId: pNamesakeId, clubId: clubC.id, name: 'Nguyễn Văn A' },
            { playerId: pNamesakeId, clubId: clubC.id, name: 'Nguyễn Văn A' },
          ];
          awayGoals = [{ playerId: homeOut.playerId, clubId: m.homeClubId, ownGoal: true }];
        } else if (m.awayClubId === clubC.id && m.homeClubId === clubD.id) {
          // pNamesake scores 2 more for clubC as "Nguyễn Văn A".
          homeGoals = [{ playerId: awayOut.playerId, clubId: m.awayClubId, ownGoal: true }];
          awayGoals = [
            { playerId: pNamesakeId, clubId: clubC.id, name: 'Nguyễn Văn A' },
            { playerId: pNamesakeId, clubId: clubC.id, name: 'Nguyễn Văn A' },
          ];
        } else if (m.homeClubId === clubC.id && m.awayClubId === clubA.id) {
          // pNamesake scores 1 more for clubC as "Nguyễn Văn A" -> total 5!
          homeGoals = [{ playerId: pNamesakeId, clubId: clubC.id, name: 'Nguyễn Văn A' }];
          awayGoals = [
            { playerId: homeOut.playerId, clubId: m.homeClubId, ownGoal: true },
            { playerId: homeOut.playerId, clubId: m.homeClubId, ownGoal: true },
          ];
        } else {
          // All remaining goals are own goals so only pMulti (5) and pNamesake (5) lead Top Scorer.
          homeGoals = Array.from({ length: homeScore }, () => ({
            playerId: awayOut.playerId,
            clubId: m.awayClubId,
            ownGoal: true,
          }));
          awayGoals = Array.from({ length: awayScore }, () => ({
            playerId: homeOut.playerId,
            clubId: m.homeClubId,
            ownGoal: true,
          }));
        }
        await setDeterministicMatchResult(h, {
          matchId: m.id,
          homeScore,
          awayScore,
          homeGoals,
          awayGoals,
          goalTypeOrdinaryId: ordinaryGoalType.id,
          goalTypeOwnId: ownGoalType.id,
        });
      }
      await rebuildSeasonStats(h);
      await h.approveAllRankings();
      const confirmed = await h.createAndConfirm();
      const stored = await h.db.client.seasonSummaryVersion.findUniqueOrThrow({
        where: { id: confirmed.versionId },
      });
      const preview = await h.get(h.base + '/reports/BM5.3?versionId=' + confirmed.versionId);
      const res = await h
        .download(
          h.base + '/reports/BM5.3/export?versionId=' + confirmed.versionId,
          preview.previewKey,
        )
        .expect(200);
      const wb = await readWorkbook(res.body as Buffer);
      const actualRows = extractVisualRows(wb);
      const expectedDate = stored.reportDate!.toISOString().slice(0, 10);

      const expectedRecipients = [
        {
          playerId: pMultiId,
          contexts: [
            { name: 'Nguyễn Văn B', club: clubA.name },
            { name: 'Nguyễn Văn A', club: clubB.name },
          ],
        },
        {
          playerId: pNamesakeId,
          contexts: [{ name: 'Nguyễn Văn A', club: clubC.name }],
        },
      ].sort((a, b) => (a.playerId < b.playerId ? -1 : 1));

      const expectedRows = [
        ['Tổng kết mùa giải'],
        ['Mùa giải', seasonRow.name],
        ['Ngày lập báo cáo', formatIsoToDisplay(expectedDate)],
        ['Danh hiệu đội bóng'],
        ['Hạng mục', 'Số lượng', 'Câu lạc bộ', 'Ghi chú'],
        ['Vô địch', 1, clubA.name],
        ['Á quân', 1, clubB.name],
        ['Hạng ba', 1, clubC.name],
        ['Đội xuống hạng'],
        ['STT', 'Thứ hạng', 'Tên đội'],
        [1, 4, clubD.name],
        ['Vua phá lưới'],
        ['STT', 'Số bàn thắng', 'Tên cầu thủ', 'Câu lạc bộ'],
        ...expectedRecipients.map((r, i) => [
          i + 1,
          5,
          r.contexts.map((c) => c.name).join('\n'),
          r.contexts.map((c) => c.club).join('\n'),
        ]),
        ['Găng tay vàng'],
        ['STT', 'Số trận giữ sạch lưới', 'Tên cầu thủ', 'Câu lạc bộ'],
        ['Không có'],
        ['Tổng số bàn thắng toàn giải', 37],
      ];

      expect(actualRows).toEqual(expectedRows);
      expect(preview.content.topScorer).toEqual({
        value: 5,
        recipients: expectedRecipients,
        absenceLabel: null,
      });
      expect(preview.content.goldenGlove).toEqual({
        value: null,
        recipients: [],
        absenceLabel: 'Không có',
      });
      expect(preview.content.totalCompetitionGoals).toBe(37);
      expect((stored.sourceSnapshot as { content: unknown }).content).toEqual(preview.content);
    }, 120000);
  },
);
