import { expect, test } from '@playwright/test';

test('PHASE 4 runner uses installed browsers without credential-bearing captures', async ({
  browser,
}, testInfo) => {
  expect(browser.version()).toMatch(/^\d+\./);
  expect(testInfo.project.use.channel).toBe(
    testInfo.project.name === 'chrome' ? 'chrome' : 'msedge',
  );
  expect(testInfo.project.use.trace).toBe('off');
  expect(testInfo.project.use.screenshot).toBe('off');
  expect(testInfo.project.use.video).toBe('off');
  expect(process.env.PLAYWRIGHT_NO_COPY_PROMPT).toBe('1');
});
