import { expect, test, type Page } from '@playwright/test';
import { activeTool } from './helpers';

type ToolProbe = { maxToolReady: number; maxConverted: number };

declare global {
  interface Window {
    __oneappToolProbe?: ToolProbe;
  }
}

async function installToolProbe(page: Page) {
  await page.addInitScript(() => {
    const probe: ToolProbe = { maxToolReady: 0, maxConverted: 0 };
    window.__oneappToolProbe = probe;
    const scan = () => {
      probe.maxToolReady = Math.max(probe.maxToolReady, document.querySelectorAll('[data-tool-ready]').length);
      probe.maxConverted = Math.max(probe.maxConverted, document.querySelectorAll('section[aria-label="Converted text"]').length);
    };
    new MutationObserver(scan).observe(document, { childList: true, subtree: true, attributes: true });
    window.setInterval(scan, 10);
  });
}

test.describe('pending navigation feedback', () => {
  // The service worker claims the page after idle and handles navigations
  // itself, bypassing page.route; block it so the route gate is deterministic.
  test.use({ serviceWorkers: 'block' });
  test.skip(({ browserName }) => browserName !== 'chromium', 'Route-throttling timing checks run in Chromium');

  test('slow tool navigation shows link and top-bar pending feedback with one tool root', async ({ page }) => {
    // Hold the route response until the pending UI has been asserted (no fixed
    // timeout race, so a loaded CI runner cannot outrun the assertion).
    let releaseRoute!: () => void;
    const routeGate = new Promise<void>((resolve) => {
      releaseRoute = resolve;
    });
    await page.route('**/t/case-converter*', async (route) => {
      await routeGate;
      await route.continue();
    });
    await installToolProbe(page);
    await page.goto('/');
    await expect(page.locator('main[data-app-ready="true"]')).toBeVisible();

    const link = page.locator('a[href="/t/case-converter"]').first();
    await link.scrollIntoViewIfNeeded();
    await link.click();

    const progress = page.locator('[data-navigation-progress="true"]');
    await progress.waitFor({ timeout: 1000 });
    // The bar only fades in after its 150ms delay so fast navigations don't flash.
    // Assert the animation contract rather than sampled opacity: a saturated
    // headless CI renderer can stall frame-driven CSS animations for seconds.
    await expect(progress).toHaveCSS('animation-delay', '0.15s');
    await expect(progress).toHaveCSS('animation-name', 'oneapp-fade-in');
    await expect(progress).toHaveCSS('animation-fill-mode', 'forwards');
    await expect(link).toHaveAttribute('aria-busy', 'true');
    await expect(link).toHaveAttribute('data-link-pending', 'true');

    releaseRoute();
    await expect(page).toHaveURL(/\/t\/case-converter$/);
    const tool = activeTool(page);
    await tool.waitFor({ timeout: 20_000 });
    await expect(tool.getByRole('heading', { level: 1, name: 'Case converter' })).toBeVisible();
    await expect(progress).toHaveCount(0);
    await expect(tool).toHaveCount(1);

    const probe = await page.evaluate(() => window.__oneappToolProbe!);
    expect(probe.maxToolReady).toBeLessThanOrEqual(1);
    expect(probe.maxConverted).toBeLessThanOrEqual(1);
  });

  test('search result navigation reports pending feedback and returns back to home', async ({ page }) => {
    let releaseRoute!: () => void;
    const routeGate = new Promise<void>((resolve) => {
      releaseRoute = resolve;
    });
    await page.route('**/t/case-converter*', async (route) => {
      await routeGate;
      await route.continue();
    });
    await page.goto('/');
    await expect(page.locator('main[data-app-ready="true"]')).toBeVisible();
    await page.keyboard.press('Control+k');
    const dialog = page.getByRole('dialog');
    await expect(dialog).toBeVisible();
    await dialog.getByRole('searchbox', { name: 'Search tools or paste anything' }).fill('case converter');
    const result = dialog.getByRole('link', { name: /Case converter/ }).first();
    await expect(result).toBeVisible();
    await result.click();

    const progress = page.locator('[data-navigation-progress="true"]');
    await progress.waitFor({ timeout: 1000 });
    await expect(progress).toHaveCSS('animation-delay', '0.15s');
    await expect(progress).toHaveCSS('animation-name', 'oneapp-fade-in');
    releaseRoute();
    await expect(page).toHaveURL(/\/t\/case-converter$/);
    await activeTool(page).waitFor({ timeout: 20_000 });
    await expect(dialog).toHaveCount(0);
    await expect(progress).toHaveCount(0);

    await page.goBack();
    await expect(page).toHaveURL(/\/$/);
    await expect(page.getByRole('heading', { level: 1, name: 'Everyday tools, fast and private' })).toBeVisible();
  });
});
