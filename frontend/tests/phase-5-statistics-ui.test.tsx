import { expect, test } from 'vitest';
import { screen, fireEvent, waitFor } from '@testing-library/react';
import { OfficialStatisticsPanel } from '../src/features/results/OfficialStatisticsPanel';
import { ResultsHistory } from '../src/features/results/ResultsHistory';
import { resultUi, resultIds, resultResponse } from './phase-5-ui.fixture';

test('statistics hides prior values during failed refresh and recovers shared ranks without editing controls', async () => {
  let failed = false;
  const view = {
    freshness: 'CURRENT',
    statisticsRevision: '1',
    currentOfficialReportVersionIds: [resultIds[0]],
    completeRegularSeason: false,
    clubRows: [
      {
        clubId: resultIds[5],
        club: { id: resultIds[5], code: 'MUN', name: 'Manchester United', abbreviation: 'MUN' },
        rank: 1,
        played: 1,
        wins: 0,
        draws: 1,
        losses: 0,
        goalsFor: 0,
        goalsAgainst: 0,
        goalDifference: 0,
        points: '1',
      },
    ],
    playerRows: [],
    standingGroups: [{ rank: 1, clubIds: [resultIds[5]] }],
    consequentialTieGroups: [],
    positiveScoringLeaders: [],
    positiveCleanSheetLeaders: [],
    leadersTruncated: false,
  };
  const ui = resultUi(
    async () =>
      failed
        ? new Response(
            JSON.stringify({
              error: { code: 'DEPENDENCY_UNAVAILABLE', message: 'Chưa xác minh nguồn' },
            }),
            { status: 503 },
          )
        : resultResponse(view),
    <OfficialStatisticsPanel seasonId={resultIds[3]} />,
  );
  await screen.findByText('Manchester United');
  expect(screen.queryByRole('spinbutton')).toBeNull();
  expect(screen.getByText('Chưa có cầu thủ ghi bàn dẫn đầu.')).toBeTruthy();
  failed = true;
  fireEvent.click(screen.getByRole('button', { name: 'Tải lại thống kê' }));
  await screen.findByRole('alert');
  expect(screen.queryByText('Manchester United')).toBeNull();
  failed = false;
  fireEvent.click(screen.getByRole('button', { name: 'Tải lại thống kê' }));
  await waitFor(() => expect(screen.getByText('Manchester United')).toBeTruthy());
  ui.unmount();
});
test('history renders safe actor, reason, before/after and version labels without exposing UUIDs', async () => {
  resultUi(
    async () =>
      new Response(
        JSON.stringify({
          requestId: 'history-test',
          data: [
            {
              id: resultIds[9],
              occurredAt: '2026-08-21T12:00:00Z',
              actionCode: 'OFFICIAL_RESULT_CORRECTED',
              actorName: 'Nguyễn Minh An',
              actorId: resultIds[8],
              reason: 'Đối chiếu BM3',
              before: { versionId: resultIds[0], homeScore: 2, awayScore: 0 },
              after: { versionId: resultIds[1], homeScore: 1, awayScore: 1 },
            },
          ],
          meta: { page: 1, pageSize: 20, total: 1 },
        }),
        { headers: { 'Content-Type': 'application/json' } },
      ),
    <ResultsHistory
      matchId={resultIds[2]}
      versions={[
        { id: resultIds[0], versionNumber: 1 },
        { id: resultIds[1], versionNumber: 2 },
      ]}
    />,
  );
  await screen.findByText('Nguyễn Minh An');
  expect(screen.getByText('Đối chiếu BM3')).toBeTruthy();
  expect(screen.getByText(/Phiên bản 1 · 2 – 0/)).toBeTruthy();
  expect(screen.getByText(/Phiên bản 2 · 1 – 1/)).toBeTruthy();
  expect(screen.queryByText(resultIds[0])).toBeNull();
});
test('denied statistics read clears the owning workspace access', async () => {
  let lost = false;
  resultUi(
    async () =>
      new Response(
        JSON.stringify({
          requestId: 'denied',
          error: { code: 'NOT_FOUND', message: 'Không tìm thấy' },
        }),
        { status: 404, headers: { 'Content-Type': 'application/json' } },
      ),
    <OfficialStatisticsPanel
      seasonId={resultIds[3]}
      onAccessLost={() => {
        lost = true;
      }}
    />,
  );
  await waitFor(() => expect(lost).toBe(true));
});
