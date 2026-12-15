import { expect, test, type Page } from '@playwright/test';

async function openTool(page: Page, slug: string, heading: string) {
  await page.goto(`/t/${slug}`);
  await expect(page.getByRole('heading', { level: 1, name: heading })).toBeVisible();
  await page.locator('[data-tool-ready="true"]').waitFor({ timeout: 20_000 });
}

test.describe('Phase 2 browser tools', () => {
  test.skip(({ browserName, isMobile }) => browserName !== 'chromium' || Boolean(isMobile), 'Desktop Chromium flows');

  test('case converter transforms live', async ({ page }) => {
    await openTool(page, 'case-converter', 'Case converter');
    await page.locator('#case-input').fill('The quick brown fox');
    await page.locator('#case-style').selectOption('snake');
    await expect(page.locator('section[aria-label="Converted text"] pre')).toHaveText('the_quick_brown_fox');
    await page.locator('#case-style').selectOption('camel');
    await expect(page.locator('section[aria-label="Converted text"] pre')).toHaveText('theQuickBrownFox');
  });

  test('number base converter shows common bases', async ({ page }) => {
    await openTool(page, 'number-base-converter', 'Number base converter');
    await page.locator('#base-input').fill('255');
    const output = page.locator('section[aria-label="Converted values"]');
    await expect(output).toContainText('11111111');
    await expect(output).toContainText('377');
    await expect(output).toContainText('ff');
  });

  test('percentage and tip calculators are correct', async ({ page }) => {
    await openTool(page, 'percentage-calculator', 'Percentage calculator');
    await expect(page.locator('section[aria-label="Result"]')).toContainText('30');
    await openTool(page, 'tip-splitter', 'Tip and bill splitter');
    await expect(page.locator('section[aria-label="Split"]')).toContainText('$57.50');
  });

  test('gradient generator emits CSS for its stops', async ({ page }) => {
    await openTool(page, 'gradient-generator', 'CSS gradient generator');
    const output = page.locator('section[aria-label="Preview"]');
    await expect(output).toContainText('background: linear-gradient(');
    await expect(output).toContainText('#5b4fe9 0%, #22c1e8 100%');
  });

  test('Docker converter emits compose YAML', async ({ page }) => {
    await openTool(page, 'docker-compose-converter', 'Docker run to Compose');
    const output = page.locator('section[aria-label="Compose service"]');
    await expect(output).toContainText('services:');
    await expect(output).toContainText('image: "nginx:alpine"');
    await expect(output).toContainText('ports:');
    await expect(output).toContainText('"8080:80"');
  });

  test('scratchpad autosaves locally and survives reload', async ({ page }) => {
    await openTool(page, 'scratchpad', 'Scratchpad');
    await page.locator('#scratchpad-text').fill('Remember the milk');
    await expect
      .poll(() => page.evaluate(() => window.localStorage.getItem('oneapp:v1:scratchpad')), { timeout: 10_000 })
      .toBe('Remember the milk');
    await page.reload();
    await page.locator('[data-tool-ready="true"]').waitFor({ timeout: 20_000 });
    await expect(page.locator('#scratchpad-text')).toHaveValue('Remember the milk');
    await expect(page.getByText('Saved locally')).toBeVisible();
    await page.getByRole('button', { name: 'Clear note' }).click();
    await expect(page.locator('#scratchpad-text')).toHaveValue('');
  });

  test('regex tester shows indexes and groups', async ({ page }) => {
    await openTool(page, 'regex-tester', 'Regex tester');
    await page.locator('#regex-pattern').fill('(\\w+)@(\\w+)\\.(\\w+)');
    await page.locator('#regex-text').fill('a@b.com and c@d.org');
    await expect(page.locator('section[aria-label="Matches"]')).toContainText('2 matches');
    await expect(page.locator('section[aria-label="Matches"]')).toContainText('Groups: a, b, com');
  });
});
