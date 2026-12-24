import { expect, test, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { ClubLogo } from '../src/features/clubs/ClubLogo';
import { PlayerPortrait } from '../src/features/players/PlayerPortrait';
import { managedMediaUrl } from '../src/shared/media/managed-media-url';
import { SessionStore } from '../src/shared/http/session-store';
import SessionContext from '../src/shared/http/session-context';
import { HttpClient } from '../src/shared/http/client';

const seasonId = '00000000-0000-4000-8000-000000000001';
const id = '00000000-0000-4000-8000-000000000002';
const legacy = { id, width: 1, height: 1, url: '/api/v1/media/' + id };
const asset = { ...legacy, seasonId, url: '/api/v1/public/seasons/' + seasonId + '/media/' + id };
test('only exact references in the selected scope resolve', () => {
  expect(managedMediaUrl(legacy)).toBe(legacy.url);
  expect(managedMediaUrl(asset, seasonId)).toBe(asset.url);
  expect(managedMediaUrl(asset, id)).toBeUndefined();
  expect(managedMediaUrl(legacy, seasonId)).toBeUndefined();
  expect(managedMediaUrl(asset)).toBeUndefined();
  for (const url of [
    'https://other.test' + asset.url,
    asset.url + '?x',
    asset.url + '#x',
    legacy.url,
    asset.url.replace(id, seasonId),
  ])
    expect(managedMediaUrl({ ...asset, url }, seasonId)).toBeUndefined();
  expect(managedMediaUrl({ ...asset, width: 0 }, seasonId)).toBeUndefined();
});
test('public logo loads during bootstrap, mismatched portrait falls back without fetching', async () => {
  const store = new SessionStore();
  const fetcher = vi
    .fn<typeof fetch>()
    .mockResolvedValue(new Response('image', { headers: { 'Content-Type': 'image/webp' } }));
  const create = URL.createObjectURL,
    revoke = URL.revokeObjectURL;
  URL.createObjectURL = vi
    .fn<typeof URL.createObjectURL>()
    .mockReturnValueOnce('blob:logo')
    .mockReturnValueOnce('blob:portrait');
  URL.revokeObjectURL = vi.fn();
  try {
    const view = render(
      <SessionContext.Provider
        value={{
          store,
          client: new HttpClient(store, fetcher),
          ready: false,
          bootstrapError: null,
          retry: vi.fn(),
        }}
      >
        <ClubLogo name="A" logo={asset} seasonId={seasonId} />
        <PlayerPortrait name="B" portrait={asset} seasonId={id} />
      </SessionContext.Provider>,
    );
    expect((await screen.findByAltText('Logo của A')).getAttribute('src')).toBe('blob:logo');
    expect(URL.revokeObjectURL).not.toHaveBeenCalled();
    expect(screen.getByRole('img', { name: /B chưa có ảnh/ })).toBeTruthy();
    expect(fetcher).toHaveBeenCalledTimes(1);
    expect(fetcher.mock.calls[0][0]).toBe(asset.url);
    // The same controls also render inside protected management screens.
    fetcher.mockResolvedValueOnce(
      new Response('portrait', { headers: { 'Content-Type': 'image/webp' } }),
    );
    view.rerender(
      <SessionContext.Provider
        value={{
          store,
          client: new HttpClient(store, fetcher),
          ready: true,
          bootstrapError: null,
          retry: vi.fn(),
        }}
      >
        <ClubLogo name="A" logo={asset} />
        <PlayerPortrait name="B" portrait={legacy} />
        <ClubLogo name="C" logo={legacy} seasonId={seasonId} />
      </SessionContext.Provider>,
    );
    expect((await screen.findByAltText(/B/)).getAttribute('src')).toBe('blob:portrait');
    expect(screen.queryByAltText('Logo của A')).toBeNull();
    expect(fetcher.mock.calls.map(([url]) => url)).toEqual([asset.url, legacy.url]);
    expect(URL.revokeObjectURL).toHaveBeenCalledTimes(1);
    expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:logo');
    view.unmount();
    expect(URL.revokeObjectURL).toHaveBeenCalledTimes(2);
    expect(URL.revokeObjectURL).toHaveBeenNthCalledWith(2, 'blob:portrait');
  } finally {
    URL.createObjectURL = create;
    URL.revokeObjectURL = revoke;
  }
});
