import { expect, test } from '@playwright/test';
import { activeTool } from './helpers';

/**
 * Verifies the Phase 2 POST Web Share Target flow end to end in a production
 * build: the service worker intercepts the multipart POST, validates and
 * stores the files in Cache Storage, redirects to /share?in=<id>, and the
 * landing page prefills the image converter and Merge PDFs tools.
 */
test('shared images and PDFs flow through the service worker into the tools', async ({ page, browserName, isMobile }) => {
  test.skip(browserName !== 'chromium' || Boolean(isMobile), 'Service-worker share-in flow is checked once in desktop Chromium');
  test.setTimeout(60_000);

  await page.goto('/');
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
  });
  await expect
    .poll(async () => page.evaluate(() => Boolean(navigator.serviceWorker.controller)), { timeout: 15_000 })
    .toBe(true);

  const landingUrl = await page.evaluate(async () => {
    const form = new FormData();
    form.append('title', 'Shared from Photos');
    form.append('text', 'check this out');
    form.append('files', new File(['fake image bytes'], 'screenshot.png', { type: 'image/png' }));
    form.append('files', new File(['%PDF-1.4 fake'], 'document.pdf', { type: 'application/pdf' }));
    const response = await fetch('/share', { method: 'POST', body: form });
    return response.url;
  });

  expect(landingUrl).toMatch(/\/share\?in=[0-9a-f-]{36}$/i);
  const shareId = new URL(landingUrl).searchParams.get('in');
  expect(shareId).toBeTruthy();

  await page.goto(`${new URL(landingUrl).pathname}${new URL(landingUrl).search}`);
  await expect(page.getByRole('heading', { name: 'What should OneApp do with this?' })).toBeVisible();
  await expect(page.getByText('screenshot.png')).toBeVisible();
  await expect(page.getByText('document.pdf')).toBeVisible();
  await expect(page.getByRole('link', { name: /Convert the shared image/ })).toHaveAttribute(
    'href',
    `/t/image-converter?shareIn=${shareId}`,
  );
  await expect(page.getByRole('link', { name: /Open in Merge PDFs/ })).toHaveAttribute(
    'href',
    `/t/merge-pdf?shareIn=${shareId}`,
  );

  await page.goto(`/t/merge-pdf?shareIn=${shareId}`);
  const mergeTool = activeTool(page);
  await mergeTool.waitFor({ timeout: 20_000 });
  await expect(mergeTool.getByText('document.pdf').first()).toBeVisible();
  await expect(mergeTool.getByText(/Loaded document\.pdf from the share sheet/)).toBeVisible();

  await page.goto(`/t/image-converter?shareIn=${shareId}`);
  const imageTool = activeTool(page);
  await imageTool.waitFor({ timeout: 20_000 });
  await expect(imageTool.getByText(/Loaded screenshot\.png from the share sheet/)).toBeVisible();
});
