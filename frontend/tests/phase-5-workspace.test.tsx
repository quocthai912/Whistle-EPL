import { expect, test } from 'vitest';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { fireEvent, screen } from '@testing-library/react';
import { ResultsWorkspace } from '../src/features/results/ResultsWorkspace';
import { reportFixture, resultResponse, resultUi } from './phase-5-ui.fixture';

test('loads an exact saved deep link and guards navigation from unsaved report changes', async () => {
  const detail = reportFixture();
  const router = createMemoryRouter(
    [{ path: '/workspace/seasons/:seasonId/results', element: <ResultsWorkspace /> }],
    {
      initialEntries: [
        `/workspace/seasons/${detail.seasonId}/results?match=${detail.matchId}&version=${detail.id}&view=report`,
      ],
    },
  );
  resultUi(
    async (url) => {
      const path = String(url);
      if (path.includes('results-seasons'))
        return resultResponse([
          {
            id: detail.seasonId,
            name: 'EPL 2026–2027',
            code: 'EPL26',
            state: 'OPEN',
            capabilities: { canRead: true, canPrepare: true, canDecide: false },
          },
        ]);
      if (path.includes('result-matches'))
        return resultResponse([
          {
            ...detail.match,
            resultState: 'UNOFFICIAL',
            officialVersionId: null,
            officialScore: null,
          },
        ]);
      if (path.includes('/report-versions')) return resultResponse([detail]);
      if (path.includes('/report'))
        return resultResponse({
          match: detail.match,
          reportCase: { id: detail.caseId, revision: '1', currentDraftVersionId: detail.id },
          pendingVersionId: null,
          officialVersionId: null,
          allowedActions: [],
          blockedReasons: [],
        });
      return resultResponse(detail);
    },
    <RouterProvider router={router} />,
  );
  await screen.findByRole('heading', { name: 'Bản nháp · Phiên bản 1' });
  fireEvent.change(screen.getByRole('textbox', { name: 'Họ tên trọng tài' }), {
    target: { value: 'Nội dung đang nhập' },
  });
  fireEvent.click(screen.getByRole('button', { name: 'Danh sách trận đấu' }));
  await screen.findByRole('dialog', { name: 'Bỏ thay đổi chưa lưu?' });
  fireEvent.click(screen.getByRole('button', { name: 'Tiếp tục chỉnh sửa' }));
  expect(screen.getByRole('textbox', { name: 'Họ tên trọng tài' })).toHaveValue(
    'Nội dung đang nhập',
  );
}, 20000);
