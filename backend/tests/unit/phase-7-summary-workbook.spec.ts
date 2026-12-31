import { Writable } from 'node:stream';
import { Workbook } from 'exceljs';
import { summaryReport } from '../../src/statistics-reporting/report-projection.service';
import { writeWorkbook } from '../../src/statistics-reporting/report-workbook.service';
import { buildSummarySnapshot } from '../../src/statistics-reporting/summary-snapshot';
import {
  closingRequestKinds,
  dependencySources,
} from '../../src/season-regulations/season-dependencies.port';
import { SeasonDependenciesService } from '../../src/season-regulations/season-dependencies.service';

const uuid = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;

async function renderWorkbook(report: Parameters<typeof writeWorkbook>[0]) {
  const chunks: Buffer[] = [];
  const output = new Writable({
    write(chunk, _enc, cb) {
      chunks.push(Buffer.from(chunk));
      cb();
    },
  });
  await writeWorkbook(report, output);
  const wb = new Workbook();
  const buf = Buffer.concat(chunks);
  await wb.xlsx.load(buf as unknown as Parameters<typeof wb.xlsx.load>[0]);
  return wb;
}

describe('BM5.3 workbook and closing port extensions (T046/T048)', () => {
  test('reopened BM5.3 workbook preserves order, skipped ranks, R=0, joint awards, literal formulas, and hides IDs', async () => {
    const clubIds = [uuid(101), uuid(102), uuid(103), uuid(104)];
    const playerIds = [uuid(201), uuid(202)];
    const versionId = uuid(301);
    const snapshot = buildSummarySnapshot({
      seasonName: 'EPL =1+1',
      basis: {
        regulationVersionId: uuid(1),
        officialReportVersionIds: [uuid(10)],
        rankingResolutionVersionIds: [uuid(20)],
      },
      completeRegularSeason: true,
      unresolvedTieCount: 0,
      relegationCount: 0,
      standings: [
        { clubId: clubIds[0], name: '=SUM(1,2) FC', rank: 1, goalsFor: 6, goalsAgainst: 2 },
        { clubId: clubIds[1], name: 'Club Beta', rank: 2, goalsFor: 4, goalsAgainst: 3 },
        { clubId: clubIds[2], name: 'Club Gamma', rank: 2, goalsFor: 4, goalsAgainst: 3 },
        { clubId: clubIds[3], name: 'Club Delta', rank: 4, goalsFor: 1, goalsAgainst: 7 },
      ],
      topScorers: {
        value: 5,
        recipients: [
          {
            playerId: playerIds[0],
            contexts: [
              { name: 'Nguyễn Văn B', club: 'Arsenal' },
              { name: 'Nguyễn Văn A', club: 'Chelsea' },
            ],
          },
          { playerId: playerIds[1], contexts: [{ name: 'Nguyễn An', club: 'Liverpool' }] },
        ],
      },
      goldenGloves: { value: null, recipients: [] },
      totalCompetitionGoals: 15,
    });

    const report = summaryReport({
      season: snapshot.content.seasonName,
      date: '2026-05-25',
      versionId,
      versionNumber: 1,
      state: 'CONFIRMED',
      sourceStatus: 'CURRENT',
      exportable: true,
      conditions: [],
      warnings: [],
      content: snapshot.content,
    });

    const wb = await renderWorkbook(report);
    expect(wb.worksheets.map((ws) => ws.name)).toEqual(['BM5.3']);
    const rows: unknown[][] = [];
    wb.getWorksheet('BM5.3')!.eachRow((row) => {
      const values: unknown[] = [];
      row.eachCell({ includeEmpty: false }, (cell) => {
        if (typeof cell.value === 'object' && cell.value && 'formula' in cell.value) {
          throw new Error('Unexpected formula cell in BM5.3 workbook');
        }
        if (cell.isMerged && cell.master !== cell) return;
        if (cell.value === '' || cell.value === null) return;
        values.push(cell.value);
      });
      rows.push(values);
    });
    const flatText = rows.flat().map(String);
    expect(rows).toEqual([
      ['Tổng kết mùa giải'],
      ['Mùa giải', 'EPL =1+1'],
      ['Ngày lập báo cáo', '25/05/2026'],
      ['Danh hiệu đội bóng'],
      ['Hạng mục', 'Số lượng', 'Câu lạc bộ', 'Ghi chú'],
      ['Vô địch', 1, '=SUM(1,2) FC'],
      ['Á quân', 2, 'Club Beta\nClub Gamma', 'Đồng hạng'],
      ['Hạng ba', 0, 'Không có', 'Bỏ qua thứ hạng'],
      ['Đội xuống hạng'],
      ['STT', 'Thứ hạng', 'Tên đội'],
      ['Không có'],
      ['Vua phá lưới'],
      ['STT', 'Số bàn thắng', 'Tên cầu thủ', 'Câu lạc bộ'],
      [1, 5, 'Nguyễn Văn B\nNguyễn Văn A', 'Arsenal\nChelsea'],
      [2, 5, 'Nguyễn An', 'Liverpool'],
      ['Găng tay vàng'],
      ['STT', 'Số trận giữ sạch lưới', 'Tên cầu thủ', 'Câu lạc bộ'],
      ['Không có'],
      ['Tổng số bàn thắng toàn giải', 15],
    ]);
    const joined = flatText.join(' ');
    for (const id of [...clubIds, ...playerIds, versionId, uuid(1), uuid(10), uuid(20)]) {
      expect(joined).not.toContain(id);
    }
  });

  test.each(['podium', 'award'])(
    'keeps wrapped %s entries within Excel row limits',
    async (kind) => {
      const clubs = Array.from({ length: 20 }, (_, i) =>
        String(i).padStart(2, '0').padEnd(40, 'X'),
      );
      const contexts = Array.from({ length: 12 }, (_, i) => ({
        name: String(i).padStart(2, '0').padEnd(200, 'N'),
        club: clubs[i],
      }));
      const { content } = buildSummarySnapshot({
        seasonName: 'EPL',
        basis: {
          regulationVersionId: uuid(1),
          officialReportVersionIds: [uuid(10)],
          rankingResolutionVersionIds: [],
        },
        completeRegularSeason: true,
        unresolvedTieCount: 0,
        relegationCount: 0,
        standings: clubs.map((name, i) => ({
          name,
          clubId: uuid(100 + i),
          rank: i === 0 ? 1 : 2,
          goalsFor: 1,
          goalsAgainst: 1,
        })),
        topScorers:
          kind === 'award'
            ? { value: 1, recipients: [{ playerId: uuid(300), contexts }] }
            : { value: null, recipients: [] },
        goldenGloves: { value: null, recipients: [] },
        totalCompetitionGoals: 20,
      });
      const book = await renderWorkbook(
        summaryReport({
          season: 'EPL',
          date: '2026-05-25',
          versionId: uuid(50),
          versionNumber: 1,
          state: 'CONFIRMED',
          sourceStatus: 'CURRENT',
          exportable: true,
          conditions: [],
          warnings: [],
          content,
        }),
      );
      const sheet = book.worksheets[0];
      const podium: string[] = [];
      const pairs: { name: string; club: string }[] = [];
      sheet.eachRow((row) => {
        expect(row.height).toBeLessThanOrEqual(409);
        const labels = row.getCell(3).text.split('\n');
        if (row.getCell(1).text === 'Á quân') {
          expect(row.getCell(2).value).toBe(19);
          podium.push(...labels);
        }
        if (row.getCell(1).value === 1 && row.getCell(2).value === 1) {
          const teams = row.getCell(4).text.split('\n');
          expect(labels.length).toBe(teams.length);
          labels.forEach((name, index) => pairs.push({ name, club: teams[index] }));
        }
      });
      expect(podium).toEqual(clubs.slice(1));
      if (kind === 'award') expect(pairs).toEqual(contexts);
    },
  );

  test('validates expanded closingRequestKinds and excludeLifecycleRequestId self-exclusion', async () => {
    const seasonId = uuid(10);
    const excludeId = uuid(99);
    const service = new SeasonDependenciesService({
      registeredWriters: [
        'registry-registration',
        'scheduling',
        'match-results',
        'statistics-reporting',
      ],
      registeredCapabilities: ['seasonClosingReadiness'],
      relationCatalog: {
        existing: async () => [...dependencySources.seasonClosingReadiness.relations],
      },
      providers: {
        seasonClosingReadiness: {
          discoverLocks: async () => [{ kind: 'season', key: seasonId, mode: 'shared' }],
          read: async () => ({
            facts: {
              summary: {
                caseExists: false,
                caseId: null,
                currentConfirmedVersionId: null,
                currentVersionState: null,
                currentStatisticsRevision: '0',
                basisStatisticsRevision: null,
                sourceSnapshot: null,
                needsReconfirmation: false,
                needsEligibilityReview: false,
              },
              unresolvedRequests: [{ kind: 'LIFECYCLE', id: excludeId }],
              waitingEffects: [],
              playingIntervals: [],
              unresolvedFuturePlans: [],
            },
            basis: {
              owner: 'statistics-reporting',
              sourceRevision: '1',
              references: [excludeId],
            },
          }),
        },
      },
    });
    const fakeTx = {
      db: {},
      assertLockCoverage: () => undefined,
    } as unknown as Parameters<typeof service.read>[1];

    expect(closingRequestKinds).toContain('RANKING_RESOLUTION');
    expect(closingRequestKinds).toContain('RANKING_REVIEW');
    expect(closingRequestKinds).toContain('SEASON_SUMMARY');
    const violated = await service.read('seasonClosingReadiness', fakeTx, {
      seasonId,
      excludeLifecycleRequestId: excludeId,
    });
    expect(violated).toMatchObject({
      status: 'UNAVAILABLE',
      basis: { cause: 'INVALID_PROVIDER_RESULT' },
    });
    const withoutExclude = await service.read('seasonClosingReadiness', fakeTx, { seasonId });
    expect(withoutExclude.status).toBe('KNOWN');
  });
});
