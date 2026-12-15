import { expect, test, type Page } from '@playwright/test';

async function openTool(page: Page, slug: string, heading: string) {
  await page.goto(`/t/${slug}`);
  await expect(page.getByRole('heading', { level: 1, name: heading })).toBeVisible();
  await expect(page.getByText('Loading tool…')).toHaveCount(0);
  await page.locator('[data-tool-ready="true"]').waitFor({ timeout: 20_000 });
}

test.describe('Phase 4 server + storage flows', () => {
  test('encrypted pastebin creates an expiring link that decrypts to the plaintext', async ({ page, context, baseURL }) => {
    const unique = `Phase 4 secret ${Date.now()} ${Math.random().toString(36).slice(2)}`;
    await openTool(page, 'encrypted-pastebin', 'Encrypted pastebin (expiring)');
    await page.locator('#paste-text').fill(unique);
    await page.getByRole('button', { name: 'Create encrypted paste' }).click();

    const linkParagraph = page.locator('section[aria-label="Share link"] p.font-mono');
    await expect(linkParagraph).toContainText(/\/t\/encrypted-pastebin#[0-9a-f-]+\.[A-Za-z0-9_-]+/, { timeout: 15_000 });
    const link = (await linkParagraph.textContent())?.trim() ?? '';
    expect(link).toMatch(/^https?:\/\//);
    const parsed = new URL(link);
    expect(parsed.pathname).toBe('/t/encrypted-pastebin');
    expect(parsed.hash).toMatch(/^#[0-9a-f-]+\.[A-Za-z0-9_-]+$/);
    const pasteId = parsed.hash.slice(1).split('.')[0];

    // The stored ciphertext on the server must never contain the plaintext.
    const apiResponse = await page.request.post(`${baseURL}/api/tools/encrypted-pastebin/read`, {
      data: { id: pasteId },
    });
    expect(apiResponse.ok()).toBe(true);
    const apiJson = (await apiResponse.json()) as { ok: boolean; payload?: string };
    expect(apiJson.ok).toBe(true);
    expect(typeof apiJson.payload).toBe('string');
    expect(apiJson.payload).not.toContain(unique);
    expect(apiJson.payload).not.toContain(parsed.hash.slice(1).split('.')[1]);

    const reader = await context.newPage();
    try {
      await reader.goto(link);
      await reader.locator('[data-tool-ready="true"]').waitFor({ timeout: 20_000 });
      const decrypted = reader.getByLabel('Decrypted paste text');
      await expect(decrypted).toHaveValue(unique, { timeout: 15_000 });
      await expect(reader.getByRole('button', { name: 'Copy text' })).toBeVisible();
      await expect(reader.getByRole('button', { name: 'Download .txt' })).toBeVisible();
    } finally {
      await reader.close();
    }
  });

  test('URL shortener creates a short link that redirects and 404s for unknown codes', async ({ page, baseURL }) => {
    const target = `${baseURL}/t/case-converter`;
    await openTool(page, 'url-shortener', 'URL shortener');
    await page.locator('#url-shortener-url').fill(target);
    await page.getByRole('button', { name: 'Shorten URL' }).click();

    const linkParagraph = page.locator('section[aria-label="Short link"] p.font-mono');
    await expect(linkParagraph).toContainText(/\/s\/[A-Za-z0-9]{4,16}$/, { timeout: 15_000 });
    const shortUrl = (await linkParagraph.textContent())?.trim() ?? '';
    expect(new URL(shortUrl).pathname).toMatch(/^\/s\/[A-Za-z0-9]{4,16}$/);

    const response = await page.goto(shortUrl);
    expect(response?.status()).toBe(200);
    expect(new URL(page.url()).pathname).toBe('/t/case-converter');

    const missing = await page.request.get(`${baseURL}/s/doesnotexist123`);
    expect(missing.status()).toBe(404);
    expect(await missing.text()).toContain('Short link not found');
  });

  test('file drop uploads a file, serves it as an attachment and 404s for unknown ids', async ({ page, baseURL }, testInfo) => {
    const content = `OneApp Phase 4 file drop ${testInfo.project.name} ${Date.now()}\nline two\n`;
    const buffer = Buffer.from(content, 'utf8');
    const filename = `phase4-${testInfo.project.name}.txt`;

    await openTool(page, 'file-drop', 'Expiring file drop');
    await page.locator('input[type="file"]').setInputFiles({
      name: filename,
      mimeType: 'text/plain',
      buffer,
    });
    await expect(page.getByText(filename)).toBeVisible();
    await expect(page.locator('#file-drop-expiry')).toHaveValue('24');
    await page.getByRole('button', { name: 'Upload file' }).click();

    const linkParagraph = page.locator('section[aria-label="Download link"] p.font-mono');
    await expect(linkParagraph).toContainText(/\/f\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i, {
      timeout: 15_000,
    });
    const shareUrl = (await linkParagraph.textContent())?.trim() ?? '';

    const download = await page.request.get(shareUrl);
    expect(download.status()).toBe(200);
    expect(await download.body()).toEqual(buffer);
    const disposition = download.headers()['content-disposition'] ?? '';
    expect(disposition).toContain('attachment');
    expect(disposition).toContain(filename);

    const missing = await page.request.get(`${baseURL}/f/00000000-0000-4000-8000-000000000000`);
    expect(missing.status()).toBe(404);
  });
});
