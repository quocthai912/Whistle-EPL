import { randomUUID } from 'node:crypto';
import { isDeepStrictEqual } from 'node:util';
import { expect, test } from '@playwright/test';
import { browserAccount } from '../../backend/tests/fixtures/browser-fixtures';
import { login } from './login';
import { browserLookup } from './phase-6-fixture';
import { viewports } from './phase-6-viewports';

const forbidden =
  /synthetic-private-canary|homegrown|evidence|contact|password|snapshot|objectKey|storageKey|reportVersionId|signatureChecked|auditId/i;
const requestId = /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/;

for (const viewport of viewports)
  test(
    'U01–U12 anonymous and signed public access at ' + viewport.width,
    async ({ page, browser }, info) => {
      test.setTimeout(180000);
      info.annotations.push({ type: 'browser-version', description: browser.version() });
      await page.setViewportSize(viewport);
      const b = browserLookup().bindings;
      const season = '/seasons/' + b.season;
      const root = '/api/v1/public';
      page.on('response', (response) => {
        if (response.status() >= 500 && new URL(response.url()).pathname.startsWith(root))
          info.annotations.push({ type: 'public failure', description: String(response.status()) });
      });
      const paths = [
        ['U03', '/seasons/' + b.otherSeason + '/players/', b.players.P01],
        ['U04', season + '/players/', b.players.P23],
        ['U05', season + '/players/', b.players.S04],
        ['U06', season + '/media/', b.media.statisticsOnly],
        ['U06', season + '/media/', b.media.erroneous],
        ['U07', season + '/media/', b.media.old],
        ['U08', season + '/media/', b.media.deleted],
        ['U09', season + '/clubs/', b.pendingClub],
        ['U10', '/matches/', b.unpublished],
      ];
      // Avoid printing the response, credentials or a DOM snapshot even on a privacy failure.
      async function probe(path: string, status: number, method = 'GET') {
        const response = await page.request.fetch(path, { method, maxRedirects: 0 });
        expect(response.status()).toBe(status);
        const body = await response.json();
        expect(requestId.test(body.requestId)).toBe(true);
        expect(forbidden.test(JSON.stringify(body))).toBe(false);
        if (status >= 400) {
          expect(Object.keys(body).sort()).toEqual(['error', 'requestId']);
          expect(Object.keys(body.error).sort()).toEqual(['code', 'message']);
        }
        info.annotations.push({ type: 'request', description: status + ' ' + body.requestId });
        return body;
      }
      const prior = new Map<string, unknown>();
      for (const signed of [false, true]) {
        if (signed) await login(page, await browserAccount());
        await page.goto('/admin/accounts');
        if (signed) await expect(page.getByRole('alert')).toContainText('yêu cầu quyền');
        else await expect(page).toHaveURL(/login$/);
        await probe('/api/v1/accounts', signed ? 403 : 401);
        await page.goto(season);
        await probe(root + season, 200);
        await expect(page.getByRole('heading', { name: 'MAIN', exact: true })).toBeVisible();
        for (const [id, prefix, target] of paths)
          await test.step(id, async () => {
            const api = root + prefix + target;
            const absent = await probe(root + prefix + randomUUID(), 404);
            const denied = await probe(api, 404);
            expect(denied.error.code).toBe('NOT_FOUND');
            expect(isDeepStrictEqual(denied.error, absent.error)).toBe(true);
            if (prefix.includes('/media/')) {
              expect(
                await page.evaluate(async (src) => {
                  const image = new Image();
                  image.src = src;
                  return image.decode().then(
                    () => true,
                    () => false,
                  );
                }, api),
              ).toBe(false);
            } else {
              await page.goto((id === 'U10' ? season : '') + prefix + target);
              await expect(
                page.getByRole('alert').filter({ hasText: 'Không tìm thấy' }),
              ).toBeVisible();
              expect(forbidden.test(await page.locator('body').innerText())).toBe(false);
            }
          });
        await test.step('U11 nested fields and session equality', async () => {
          for (const path of [
            '/clubs',
            '/players',
            '/players/' + b.players.P01,
            '/clubs/' + b.clubs.A,
            '/matches',
            '/standings',
            '/player-statistics',
          ]) {
            const { data, meta } = await probe(root + season + path, 200);
            const facts = { data, total: meta.total };
            if (signed) expect(isDeepStrictEqual(facts, prior.get(path))).toBe(true);
            else prior.set(path, facts);
          }
          await page.goto(season + '/players/' + b.players.P01);
          await expect(page.getByText(/Trần An/).first()).toBeVisible();
          expect(forbidden.test(await page.locator('body').innerText())).toBe(false);
          const url = root + season + '/media/' + b.media.portrait;
          const image = await page.request.get(url);
          expect(image.status()).toBe(200);
          expect(image.headers()['content-type']).toContain('image/webp');
          expect(
            await page.evaluate(async (src) => {
              const img = new Image();
              img.src = src;
              await img.decode();
              return img.naturalWidth;
            }, url),
          ).toBe(1);
          await probe('/api/v1/media/' + b.media.portrait, 404);
        });
        await test.step('U12 invalid query and method', async () => {
          const url = root + season + '/players';
          for (const suffix of [
            '?snapshot[evidence][contact]=synthetic-private-canary',
            '?page=1&page=2',
          ]) {
            await probe(url + suffix, 400);
            expect(
              await page.evaluate(async (path) => (await fetch(path)).status, url + suffix),
            ).toBe(400);
          }
          await probe(url, 405, 'POST');
          expect(
            await page.evaluate(
              async (path) => (await fetch(path, { method: 'POST' })).status,
              url,
            ),
          ).toBe(405);
        });
        await page.goto('/internal');
        await expect(page).toHaveURL(signed ? /internal$/ : /login$/);
        if (signed) {
          const second = await page.context().newPage();
          await second.goto('/internal');
          const logout = { name: 'Đăng xuất', exact: true };
          await expect(second.getByRole('button', logout)).toBeVisible();
          await page.getByRole('button', logout).click();
          await expect(page).toHaveURL(/login$/);
          await second.bringToFront();
          await second.evaluate(() => window.dispatchEvent(new Event('focus')));
          await expect(second).toHaveURL(/login$/);
          await expect(second.getByRole('button', logout)).toHaveCount(0);
          await second.goto(season);
          await expect(second.getByRole('heading', { name: 'MAIN', exact: true })).toBeVisible();
          await second.close();
          await probe('/api/v1/accounts', 401);
        }
      }
    },
  );
