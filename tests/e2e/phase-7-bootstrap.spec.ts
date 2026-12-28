import { expect, test } from '@playwright/test';

test('PHASE 7 fixture identity and anonymous workspace denial', async ({ page }) => {
  const seasonId = process.env.PHASE7_SEASON_ID;
  expect(seasonId).toBeTruthy();
  const response = await page.request.get('/api/v1/public/seasons');
  expect(response.status()).toBe(200);
  const { data } = await response.json();
  expect(data).toContainEqual(expect.objectContaining({ id: seasonId, name: 'P7_0' }));
  await page.goto('/workspace/seasons');
  await expect(page).toHaveURL('/login');
  await expect(page.locator('input[type="password"]')).toBeVisible();
});
