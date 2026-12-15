import { expect, test } from '@playwright/test';

/**
 * Verifies the Phase 2 installable/offline promises in a production build:
 * the service worker registers, caches the shell and a visited tool, and that
 * tool keeps working with the network switched off.
 */
test('a visited browser tool works offline through the service worker', async ({ page, context, browserName, isMobile }) => {
  test.skip(browserName !== 'chromium' || Boolean(isMobile), 'Service-worker offline flow is checked once in desktop Chromium');
  test.setTimeout(60_000);

  await page.goto('/');
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
  });
  // If the first load happened before the worker claimed the page, reload once under its control.
  await expect
    .poll(async () => page.evaluate(() => Boolean(navigator.serviceWorker.controller)), { timeout: 15_000 })
    .toBe(true);

  // Opening the tool while online populates the runtime cache with HTML and chunks.
  await page.goto('/t/word-counter');
  await page.getByRole('heading', { level: 1, name: 'Word and character counter' }).waitFor();
  await expect(page.getByText('Loading tool…')).toHaveCount(0);
  await page.locator('[data-tool-ready="true"]').waitFor();
  // Wait for both the page HTML and its static chunks to land in the runtime cache.
  await expect
    .poll(
      async () =>
        page.evaluate(async () => {
          const keys = await caches.keys();
          const runtime = keys.find((key) => key.startsWith('oneapp-') && key.endsWith('-runtime'));
          if (!runtime) return false;
          const requests = await (await caches.open(runtime)).keys();
          const urls = requests.map((request) => request.url);
          const pageCached = urls.some((url) => new URL(url).pathname.endsWith('/t/word-counter'));
          const chunksCached = urls.some((url) => url.includes('/_next/static/'));
          return pageCached && chunksCached;
        }),
      { timeout: 15_000 },
    )
    .toBe(true);

  await context.setOffline(true);
  await page.reload({ waitUntil: 'domcontentloaded' });
  await expect(page.getByRole('heading', { level: 1, name: 'Word and character counter' })).toBeVisible({ timeout: 15_000 });
  await page.locator('[data-tool-ready="true"]').waitFor({ timeout: 15_000 });

  // The tool is actually usable offline, not just its HTML shell.
  await page.locator('#counter-text').fill('Offline counting still works');
  await expect(page.locator('section[aria-label="Counts"] p.text-4xl')).toHaveText('4');
  await page.getByRole('button', { name: 'Copy stats' }).first().click();

  await context.setOffline(false);
});
