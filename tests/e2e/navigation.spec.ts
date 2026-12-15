import { expect, test } from '@playwright/test';
import { activeTool } from './helpers';
import { tools } from '../../src/tools/registry';

test.describe('shell, search and theme', () => {
  test('home follows the phone-first order: search, categories, all tools', async ({ page }, testInfo) => {
    await page.goto('/');
    await expect(page.getByRole('heading', { level: 1, name: 'Everyday tools, fast and private' })).toBeVisible();
    const search = page.getByRole('button', { name: /Search tools or paste a link/ });
    await expect(search).toBeVisible();
    await expect(page.getByRole('button', { name: 'Paste anything' })).toBeVisible();
    const categories = page.getByRole('heading', { name: 'Categories' });
    const allTools = page.getByRole('heading', { name: 'All tools' });
    await expect(categories).toBeVisible();
    await expect(allTools).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Favourites' })).toHaveCount(0);
    await expect(page.getByRole('heading', { name: 'Recents' })).toHaveCount(0);

    const searchBox = await search.boundingBox();
    const categoriesBox = await categories.boundingBox();
    const allToolsBox = await allTools.boundingBox();
    expect(searchBox).not.toBeNull();
    expect(categoriesBox).not.toBeNull();
    expect(allToolsBox).not.toBeNull();
    expect(searchBox!.y).toBeLessThan(categoriesBox!.y);
    expect(categoriesBox!.y).toBeLessThan(allToolsBox!.y);

    // Every live tool is linked from the home page (list comes from the registry).
    const hrefs = await page.locator('#all-tools a[href^="/t/"]').evaluateAll((links) => links.map((link) => link.getAttribute('href')));
    expect(new Set(hrefs).size).toBe(tools.length);

    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(overflow, 'home page horizontal overflow').toBeLessThanOrEqual(1);

    if (testInfo.project.name === 'phone-chromium' || testInfo.project.name === 'phone-webkit') {
      const nav = page.getByRole('navigation', { name: 'Primary' });
      await expect(nav).toBeVisible();
      for (const label of ['Home', 'Search', 'All tools']) {
        await expect(nav.getByRole('link', { name: label }).or(nav.getByRole('button', { name: label }))).toBeVisible();
      }
      await expect(nav.getByText('Theme', { exact: true })).toBeVisible();
      await expect(nav.getByRole('button', { name: /^Theme: .* Switch theme$/ })).toBeVisible();
      await expect(nav.getByText('Favourites', { exact: true })).toHaveCount(0);
      await expect(nav.getByText('Settings', { exact: true })).toHaveCount(0);
    }
  });

  test('search opens with the keyboard, recognises pasted links and closes on back', async ({ page }) => {
    await page.goto('/');
    await expect(page.locator('main[data-app-ready="true"]')).toBeVisible();
    await page.keyboard.press('Control+k');
    const dialog = page.getByRole('dialog');
    await expect(dialog).toBeVisible();
    await expect(dialog.getByRole('heading', { name: 'Search' })).toBeVisible();

    const input = dialog.getByRole('searchbox', { name: 'Search tools or paste anything' });
    await input.fill('https://example.com/from-search');
    await expect(dialog.getByText('Looks like a link')).toBeVisible();
    const qrLink = dialog.getByRole('link', { name: /QR code generator/ }).first();
    await expect(qrLink).toBeVisible();
    expect(await qrLink.getAttribute('href')).toMatch(/^\/t\/qr-code-generator#i=/);
    await expect(dialog.getByText('URL parser')).toBeVisible();

    // The system/browser back gesture closes the sheet and stays on the page.
    await page.goBack();
    await expect(dialog).toBeHidden();
    expect(new URL(page.url()).pathname).toBe('/');
    await expect(page.getByRole('heading', { level: 1, name: 'Everyday tools, fast and private' })).toBeVisible();
  });

  test('favourites and settings routes are gone with no leftover links or star buttons', async ({ page }) => {
    await page.goto('/');
    await expect(page.locator('a[href="/favourites"], a[href="/settings"]')).toHaveCount(0);
    await expect(page.getByRole('link', { name: /favourites|settings/i })).toHaveCount(0);
    await expect(page.getByRole('button', { name: /favourite/i })).toHaveCount(0);

    for (const path of ['/favourites', '/settings']) {
      const response = await page.goto(path);
      expect(response?.status()).toBe(404);
      await expect(page.getByRole('heading', { name: 'Page not found' })).toBeVisible();
      await expect(page.locator('a[href="/favourites"], a[href="/settings"]')).toHaveCount(0);
    }

    await page.goto('/t/qr-code-generator');
    await expect(page.getByRole('heading', { level: 1, name: 'QR code generator' })).toBeVisible();
    await expect(page.getByRole('button', { name: /favourite/i })).toHaveCount(0);
  });

  test('theme cycles from the shell control, persists across reloads and updates html/meta', async ({ page }) => {
    await page.goto('/');
    await expect(page.locator('main[data-app-ready="true"]')).toBeVisible();
    const themeToggle = () => page.getByRole('button', { name: /^Theme:/ }).first();
    const storedTheme = () =>
      page.evaluate(() => {
        const raw = window.localStorage.getItem('oneapp:v1:prefs');
        return raw ? ((JSON.parse(raw) as { theme?: string }).theme ?? null) : null;
      });

    await expect(themeToggle()).toHaveAccessibleName('Theme: System. Switch theme');

    // System -> Light
    await themeToggle().click();
    await expect(themeToggle()).toHaveAccessibleName('Theme: Light. Switch theme');
    await expect(page.locator('html')).not.toHaveClass(/dark/);
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
    await expect(page.locator('meta[name="theme-color"]').first()).toHaveAttribute('content', '#fafafa');
    await expect.poll(storedTheme).toBe('light');

    await page.reload();
    await expect(themeToggle()).toHaveAccessibleName('Theme: Light. Switch theme');
    await expect(page.locator('html')).not.toHaveClass(/dark/);
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
    await expect.poll(storedTheme).toBe('light');

    // Light -> Dark
    await themeToggle().click();
    await expect(themeToggle()).toHaveAccessibleName('Theme: Dark. Switch theme');
    await expect(page.locator('html')).toHaveClass(/dark/);
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
    await expect(page.locator('meta[name="theme-color"]').first()).toHaveAttribute('content', '#101012');
    await expect.poll(storedTheme).toBe('dark');

    await page.reload();
    await expect(themeToggle()).toHaveAccessibleName('Theme: Dark. Switch theme');
    await expect(page.locator('html')).toHaveClass(/dark/);
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
    await expect.poll(storedTheme).toBe('dark');

    // Dark -> System, restoring the default so no theme leaks.
    await themeToggle().click();
    await expect(themeToggle()).toHaveAccessibleName('Theme: System. Switch theme');
    await expect(page.locator('html')).toHaveAttribute('data-theme', /^(light|dark)$/);
    await expect.poll(storedTheme).toBe('system');
  });

  test('manifest is installable and registers a share target', async ({ request }) => {
    const response = await request.get('/manifest.webmanifest');
    expect(response.ok()).toBe(true);
    const manifest = (await response.json()) as {
      display: string;
      start_url: string;
      icons: Array<{ sizes: string; purpose?: string }>;
      share_target?: {
        action: string;
        method: string;
        enctype?: string;
        params: Record<string, string | Array<{ name: string; accept: string[] }>>;
      };
    };
    expect(manifest.display).toBe('standalone');
    expect(manifest.start_url).toBe('/');
    expect(manifest.icons.some((icon) => icon.sizes === '512x512' && icon.purpose === 'maskable')).toBe(true);
    expect(manifest.share_target).toMatchObject({ action: '/share', method: 'POST', enctype: 'multipart/form-data' });
    expect(manifest.share_target?.params.url).toBe('url');
    expect(manifest.share_target?.params.files).toEqual([
      {
        name: 'files',
        accept: expect.arrayContaining(['image/png', 'image/jpeg', 'image/webp', 'image/avif', 'image/gif', 'application/pdf']),
      },
    ]);
  });

  test('share target landing offers the QR generator with content prefilled', async ({ page }) => {
    await page.goto('/share?url=https%3A%2F%2Fexample.com%2Fshared&title=Shared+link');
    await expect(page.getByRole('heading', { name: 'What should OneApp do with this?' })).toBeVisible();
    const qr = page.getByRole('link', { name: /Create a QR code/ });
    await expect(qr).toBeVisible();
    expect(await qr.getAttribute('href')).toMatch(/^\/t\/qr-code-generator#i=/);
    await qr.click();
    await expect(page).toHaveURL(/\/t\/qr-code-generator#i=/);
    const tool = activeTool(page);
    await tool.waitFor({ timeout: 20_000 });
    await expect(tool.locator('#qr-text')).toHaveValue('https://example.com/shared');
  });

  test('share target landing handles a missing or invalid file share gracefully', async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (error) => errors.push(error.message));
    await page.goto('/share?in=not-a-valid-share-id');
    await expect(page.getByRole('heading', { name: 'What should OneApp do with this?' })).toBeVisible();
    await expect(page.getByRole('alert').filter({ hasText: 'could not be loaded' })).toContainText('could not be loaded');
    expect(errors).toEqual([]);

    await page.goto('/share?inError=1');
    await expect(page.getByRole('heading', { name: 'What should OneApp do with this?' })).toBeVisible();
    await expect(page.getByRole('alert').filter({ hasText: 'could not be loaded' })).toContainText('could not be loaded');
  });

  test('every category page renders its tools without the error boundary', async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (error) => errors.push(error.message));
    await page.goto('/');
    const hrefs = await page.locator('section[aria-labelledby="categories-heading"] a[href^="/c/"]').evaluateAll((links) => [...new Set(links.map((link) => link.getAttribute('href')!))]);
    expect(hrefs.length).toBeGreaterThan(5);
    for (const href of hrefs) {
      await page.goto(href, { waitUntil: 'domcontentloaded' });
      await expect(page.getByText('Something went wrong')).toHaveCount(0);
      await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
      await expect(page.locator('a[href^="/t/"]').first()).toBeVisible();
    }
    expect(errors).toEqual([]);
  });

  test('HTTPS guide and 404 pages render', async ({ page }) => {
    await page.goto('/docs/https');
    await expect(page.getByRole('heading', { level: 1, name: 'HTTPS setup' })).toBeVisible();
    await expect(page.getByText('Caddyfile').first()).toBeVisible();

    await page.goto('/this-page-does-not-exist');
    await expect(page.getByRole('heading', { name: 'Page not found' })).toBeVisible();
  });
});
