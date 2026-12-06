import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { afterEach, expect, it, vi } from 'vitest';
import { App } from '../src/app/App';

const account = {
  id: 'admin',
  personnelCode: 'ADMIN',
  fullName: 'Quản trị viên',
  username: 'admin',
  changeRequired: false,
};
const envelope = (data: unknown) => Response.json({ data, requestId: 'audit-request' });
const openAudit = () =>
  render(
    <MemoryRouter initialEntries={['/admin/audit']}>
      <App />
    </MemoryRouter>,
  );
afterEach(() => vi.unstubAllGlobals());

it('denies direct audit navigation without requesting records for ordinary accounts', async () => {
  const fetcher = vi.fn(async () => envelope(account));
  vi.stubGlobal('fetch', fetcher);
  openAudit();
  await screen.findByText(
    'Chức năng này yêu cầu quyền được phân công. Vui lòng liên hệ Quản trị viên nếu bạn cần sử dụng.',
    undefined,
    { timeout: 5000 },
  );
  expect(fetcher.mock.calls).toHaveLength(1);
});

it('shows read-only metadata in Vietnamese and renders stored text literally', async () => {
  const label = '<img src=x onerror=alert(1)>';
  const fetcher = vi.fn(async (path: string) =>
    path.endsWith('/auth/session')
      ? envelope({ ...account, systemRoles: [{ roleCode: 'SYSTEM_ADMINISTRATOR' }] })
      : envelope({
          page: 1,
          pageSize: 20,
          total: 1,
          items: [
            {
              id: 'row',
              actorKind: 'ACCOUNT',
              actorId: 'admin',
              actorName: 'Nguyễn An',
              occurredAt: '2026-11-05T03:00:00Z',
              actionCode: 'ACCOUNT_UPDATED',
              objectKind: 'Account',
              objectName: label,
              outcome: 'SUCCESS',
              reason: label,
              after: { fullName: label },
            },
          ],
        }),
  );
  vi.stubGlobal('fetch', fetcher);
  openAudit();
  await screen.findByRole('heading', { name: 'Tra cứu nhật ký hoạt động' }, { timeout: 5000 });
  expect(await screen.findByRole('cell', { name: label })).toBeVisible();
  fireEvent.click(screen.getByRole('button', { name: 'Chi tiết' }));
  const detail = await screen.findByRole('dialog');
  expect(detail).toHaveTextContent(label);
  expect(detail.querySelector('img')).toBeNull();
  expect(screen.queryByRole('button', { name: /xuất nhật ký|chỉnh sửa|xóa bản ghi/i })).toBeNull();
  expect(fetcher.mock.calls).toHaveLength(2);
}, 10000);

it('renders Vietnamese labels and Vietnam time for scheduling audit payload fields and states', async () => {
  const fetcher = vi.fn(async (path: string) =>
    path.endsWith('/auth/session')
      ? envelope({ ...account, systemRoles: [{ roleCode: 'SYSTEM_ADMINISTRATOR' }] })
      : envelope({
          page: 1,
          pageSize: 20,
          total: 1,
          items: [
            {
              id: 'sched-1',
              actorKind: 'ACCOUNT',
              actorId: 'officer-1',
              actorName: 'Trần Lập Lịch',
              occurredAt: '2026-08-12T03:00:00.000Z',
              actionCode: 'SCHEDULE_DRAFT_ITEM_UPDATED',
              objectKind: 'ScheduleVersion',
              objectId: 'version-1',
              objectName: null,
              seasonCode: '2026_2027',
              seasonId: 'season-1',
              outcome: 'SUCCESS',
              reason: null,
              before: {
                state: 'DRAFT',
                scheduledAt: null,
                stadiumId: null,
              },
              after: {
                state: 'PENDING',
                scheduledAt: '2026-08-20T13:00:00.000Z',
                stadiumId: 'stadium-1',
                totalFixtures: 12,
                successorVersionId: 'version-2',
              },
            },
          ],
        }),
  );
  vi.stubGlobal('fetch', fetcher);
  openAudit();
  await screen.findByRole('heading', { name: 'Tra cứu nhật ký hoạt động' }, { timeout: 5000 });
  expect(await screen.findByRole('cell', { name: 'Cập nhật phân bổ trận đấu' })).toBeVisible();
  expect(await screen.findByRole('cell', { name: 'Phiên bản lịch thi đấu' })).toBeVisible();
  fireEvent.click(screen.getByRole('button', { name: 'Chi tiết' }));
  const detail = await screen.findByRole('dialog');
  expect(detail).toHaveTextContent('Bản nháp');
  expect(detail).toHaveTextContent('Chờ duyệt');
  expect(detail).toHaveTextContent('Giờ thi đấu');
  expect(detail).toHaveTextContent('20/08/2026');
  expect(detail).toHaveTextContent('20:00');
  expect(detail).toHaveTextContent('Tổng số trận đấu');
  expect(detail).toHaveTextContent('Mã sân thi đấu');
  expect(detail).toHaveTextContent('Mã phiên bản kế tiếp');
  expect(detail).not.toHaveTextContent(/totalFixtures|successorVersionId|scheduledAt|stadiumId/);
}, 10000);
