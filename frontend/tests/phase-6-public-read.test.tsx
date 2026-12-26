import { useState } from 'react';
import { act, renderHook, waitFor } from '@testing-library/react';
import { expect, test, vi } from 'vitest';
import { HttpClient } from '../src/shared/http/client';
import { SessionStore } from '../src/shared/http/session-store';
import { usePublicRead } from '../src/features/public-lookup/use-public-read';

const seasonId = '00000000-0000-4000-8000-000000000001';
const token = 'v1.' + 'a'.repeat(64);
const success = (name: string) =>
  Response.json({
    data: [{ name }],
    meta: { page: 1, total: 25, pageSize: 20, readBasis: token },
    requestId: 'ok',
  });
const error = (code: string, status: number) =>
  Response.json({ error: { code, message: 'unsafe' }, requestId: 'failure' }, { status });
const intent = (page: number, q = 'A') => ({
  collection: 'clubs' as const,
  seasonId,
  query: { q, sort: 'nameAsc' as const, page, pageSize: 20 },
});
test('fresh mount ignores orphan page, follows matching basis and invalidates changed data', async () => {
  const fetcher = vi
    .fn<typeof fetch>()
    .mockResolvedValueOnce(success('A'))
    .mockResolvedValueOnce(error('BASIS_CHANGED', 409))
    .mockResolvedValueOnce(error('NOT_FOUND', 404));
  const client = new HttpClient(new SessionStore(), fetcher);
  const { result } = renderHook(() => {
    const [page, setPage] = useState(3);
    return { ...usePublicRead(client, intent(page), setPage), page, setPage };
  });
  await waitFor(() => expect(result.current.response?.data[0].name).toBe('A'));
  expect(result.current.page).toBe(1);
  expect(fetcher.mock.calls[0][0]).toContain('/public/seasons/' + seasonId + '/clubs?');
  expect(fetcher.mock.calls[0][0]).toContain('page=1');
  act(() => result.current.setPage(2));
  await waitFor(() => expect(result.current.changed).toBe(true));
  expect(fetcher.mock.calls[1][0]).toContain('readBasis=' + token);
  expect(result.current.response).toBeUndefined();

  await waitFor(() => expect(result.current.error?.code).toBe('NOT_FOUND'));
  expect(fetcher).toHaveBeenCalledTimes(3);
  expect(result.current.page).toBe(1);
  expect(fetcher.mock.calls[2][0]).toContain('q=A');
  expect(fetcher.mock.calls[2][0]).not.toContain('readBasis');
  expect(result.current.response).toBeUndefined();
});
test('aborts superseded scope and ignores a late response even if transport ignores abort', async () => {
  let resolve!: (value: Response) => void;
  const old = {
    promise: new Promise<Response>((r) => {
      resolve = r;
    }),
  };
  const fetcher = vi
    .fn<typeof fetch>()
    .mockReturnValueOnce(old.promise)
    .mockResolvedValueOnce(success('B'));
  const client = new HttpClient(new SessionStore(), fetcher);
  const { result, rerender } = renderHook(
    (q: string) => usePublicRead(client, intent(1, q), vi.fn()),
    { initialProps: 'A' },
  );
  rerender('B');
  expect(fetcher.mock.calls[0][1]?.signal?.aborted).toBe(true);
  await waitFor(() => expect(result.current.response?.data[0].name).toBe('B'));
  await act(async () => resolve(success('A')));
  expect(result.current.response?.data[0].name).toBe('B');
});
test.each(['STATISTICS_NOT_READY', 'TRANSACTION_UNAVAILABLE', 'DEPENDENCY_UNAVAILABLE'])(
  'preserves safe %s',
  async (code) => {
    await expect(
      new HttpClient(new SessionStore(), async () => error(code, 503)).request('/public/seasons'),
    ).rejects.toMatchObject({ code, message: expect.not.stringContaining('unsafe') });
  },
);

import { MemoryRouter } from 'react-router';
import { render, screen } from '@testing-library/react';
import { FoundationRouter } from '../src/app/router';
test('mounts lookup navigation without requiring session readiness', () => {
  render(
    <MemoryRouter initialEntries={['/seasons/' + seasonId + '/clubs']}>
      <FoundationRouter />
    </MemoryRouter>,
  );
  expect(screen.getByRole('link', { name: 'Lịch thi đấu' }).getAttribute('href')).toBe(
    '/seasons/' + seasonId + '/schedule',
  );
  expect(screen.queryByText('Nền tảng quản trị giải đấu')).toBeNull();
});

test('invalid season produces recoverable input failure without network access', async () => {
  const fetcher = vi.fn<typeof fetch>();
  const client = new HttpClient(new SessionStore(), fetcher);
  const { result } = renderHook(() =>
    usePublicRead(client, { ...intent(1), seasonId: 'bad' }, vi.fn()),
  );
  await waitFor(() => expect(result.current.error?.code).toBe('INVALID_INPUT'));
  expect(fetcher).not.toHaveBeenCalled();
});
test('session remount clears rows and restarts URL page without prior basis', async () => {
  const store = new SessionStore();
  const fetcher = vi
    .fn<typeof fetch>()
    .mockResolvedValueOnce(success('old'))
    .mockResolvedValueOnce(success('new'));
  const client = new HttpClient(store, fetcher);
  const mount = () =>
    renderHook(() => {
      const [page, setPage] = useState(2);
      return usePublicRead(client, intent(page), setPage);
    });
  const first = mount();
  await waitFor(() => expect(first.result.current.response?.data[0].name).toBe('old'));
  first.unmount();
  store.clear('Đăng xuất');
  const second = mount();
  expect(second.result.current.response).toBeUndefined();
  await waitFor(() => expect(second.result.current.response?.data[0].name).toBe('new'));
  expect(fetcher.mock.calls[1][0]).not.toContain('readBasis');
});
