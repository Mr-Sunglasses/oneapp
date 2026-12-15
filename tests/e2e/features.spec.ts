import { expect, test, type Page } from '@playwright/test';
import { deflateSync } from 'node:zlib';
import { PDFDocument } from '@cantoo/pdf-lib';
import { encodeQR } from 'qr';

/* ---------- fixtures ---------- */

function crc32(buffer: Buffer): number {
  let crc = 0xffffffff;
  for (const byte of buffer) {
    crc ^= byte;
    for (let bit = 0; bit < 8; bit += 1) {
      crc = (crc >>> 1) ^ (0xedb88320 & -(crc & 1));
    }
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function pngChunk(type: string, data: Buffer): Buffer {
  const length = Buffer.alloc(4);
  length.writeUInt32BE(data.length, 0);
  const typeAndData = Buffer.concat([Buffer.from(type, 'ascii'), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(typeAndData), 0);
  return Buffer.concat([length, typeAndData, crc]);
}

/** Minimal RGBA PNG fixture, built with zlib so no binary file is committed. */
function makePng(width = 8, height = 8): Buffer {
  const signature = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  const raw = Buffer.alloc((width * 4 + 1) * height);
  for (let y = 0; y < height; y += 1) {
    const rowStart = y * (width * 4 + 1);
    raw[rowStart] = 0; // filter: none
    for (let x = 0; x < width; x += 1) {
      const offset = rowStart + 1 + x * 4;
      raw[offset] = Math.round((x / (width - 1)) * 255);
      raw[offset + 1] = Math.round((y / (height - 1)) * 255);
      raw[offset + 2] = 180;
      raw[offset + 3] = 255;
    }
  }
  return Buffer.concat([
    signature,
    pngChunk('IHDR', ihdr),
    pngChunk('IDAT', deflateSync(raw)),
    pngChunk('IEND', Buffer.alloc(0)),
  ]);
}

async function openTool(page: Page, slug: string, heading: string) {
  await page.goto(`/t/${slug}`);
  await expect(page.getByRole('heading', { level: 1, name: heading })).toBeVisible();
  await expect(page.getByText('Loading tool…')).toHaveCount(0);
  // ToolShell sets this after the lazily loaded tool has mounted and hydrated.
  await page.locator('[data-tool-ready="true"]').waitFor({ timeout: 20_000 });
}

/* ---------- tests (desktop Chromium; smoke covers phones) ---------- */

test.describe('key tool flows', () => {
  test.skip(({ browserName, isMobile }) => browserName !== 'chromium' || Boolean(isMobile), 'Desktop Chromium feature checks');

  test('JSON formatter formats, sorts keys, validates and reports line/column', async ({ page }) => {
    await openTool(page, 'json-formatter', 'JSON formatter and validator');
    const input = page.locator('.cm-content').first();
    await input.click();
    await page.keyboard.insertText('{"b":2,"a":[1,2]}');
    const output = page.locator('.cm-content').nth(1);
    await expect(output).toContainText('"b": 2', { timeout: 10_000 });
    await expect(output).toContainText('"a": [');

    await page.getByRole('switch', { name: 'Sort keys alphabetically' }).click();
    await expect.poll(async () => {
      const text = await output.innerText();
      return text.indexOf('"a"') < text.indexOf('"b"') && text.includes('"a"');
    }).toBe(true);

    await input.click();
    await page.keyboard.press('Control+A');
    await page.keyboard.insertText('{\n  "a": 1,\n  "b": oops\n}');
    const alert = page.locator('section[aria-label="Formatted output"] [role="alert"]');
    await expect(alert).toContainText('Could not parse JSON');
    await expect(alert).toContainText('Line 3, column');
  });

  test('Base64 encodes and decodes UTF-8 text', async ({ page }) => {
    await openTool(page, 'base64-text', 'Base64 text encoder and decoder');
    await page.locator('#base64-input').fill('hello world');
    await expect(page.locator('section[aria-label="Base64 output"] pre')).toHaveText('aGVsbG8gd29ybGQ=');

    await page.getByRole('tab', { name: 'Base64 → Text' }).click();
    await page.locator('#base64-input').fill('5L2g5aW9');
    await expect(page.locator('section[aria-label="Decoded text"] pre')).toHaveText('你好');
  });

  test('text diff shows changes and offers a patch', async ({ page }) => {
    await openTool(page, 'text-diff', 'Text diff');
    const editors = page.locator('.cm-content');
    await editors.nth(0).click();
    await page.keyboard.insertText('alpha\nbeta\ngamma');
    await editors.nth(1).click();
    await page.keyboard.insertText('alpha\nbeta changed\ngamma\ndelta');
    const output = page.locator('section[aria-label="Differences"]');
    await expect(output).toContainText('+2', { timeout: 10_000 });
    await expect(output).toContainText('−1');
    await expect(page.locator('.cm-mergeView')).toBeVisible({ timeout: 15_000 });
    await expect(page.getByRole('button', { name: 'Copy patch' })).toBeEnabled();
  });

  test('word counter updates counts and reading time', async ({ page }) => {
    await openTool(page, 'word-counter', 'Word and character counter');
    await page.locator('#counter-text').fill('Hello world. This is a test.');
    const counts = page.locator('section[aria-label="Counts"]');
    await expect(counts.locator('p.text-4xl')).toHaveText('6');
    await expect(counts).toContainText('Sentences');
    await expect(counts).toContainText('3');
  });

  test('password generator creates strong secrets and regenerates', async ({ page }) => {
    await openTool(page, 'password-generator', 'Password and passphrase generator');
    const value = page.locator('section[aria-label="Your password"] p.font-mono');
    await expect(value).toHaveText(/.{20}/);
    const first = await value.innerText();
    expect(first).toMatch(/[a-z]/);
    expect(first).toMatch(/[A-Z]/);
    expect(first).toMatch(/[0-9]/);
    expect(first).toMatch(/[^A-Za-z0-9]/);
    await page.getByRole('button', { name: 'Regenerate' }).first().click();
    await expect.poll(async () => (await value.innerText()) !== first).toBe(true);

    await page.getByRole('tab', { name: 'Passphrase' }).click();
    const passphrase = page.locator('section[aria-label="Your passphrase"] p.font-mono');
    await expect(passphrase).toHaveText(/\w+-\w+-\w+-\w+-\w+/);
  });

  test('UUID/ULID/NanoID generator produces valid unique IDs', async ({ page }) => {
    await openTool(page, 'uuid-generator', 'UUID, ULID and NanoID generator');
    const codes = page.locator('section[aria-label="UUID v4 values"] li code');
    await expect(codes).toHaveCount(5);
    const first = await codes.first().innerText();
    expect(first).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
    await page.getByRole('button', { name: 'Regenerate' }).first().click();
    await expect.poll(async () => (await codes.first().innerText()) !== first).toBe(true);

    await page.getByRole('tab', { name: 'ULID', exact: true }).click();
    await expect(page.locator('section[aria-label="ULID values"] li code').first()).toHaveText(/^[0-9A-HJKMNP-TV-Z]{26}$/);
    await page.getByRole('tab', { name: 'NanoID', exact: true }).click();
    await expect(page.locator('section[aria-label="NanoID values"] li code').first()).toHaveText(/^[A-Za-z0-9_-]{21}$/);
  });

  test('hash worker computes SHA-256 for text and files, and HMAC changes the digest', async ({ page }) => {
    await openTool(page, 'hash-generator', 'Hash, HMAC and file checksum');
    const digest = page.locator('section[aria-label="Digest"] code').first();
    await page.locator('#hash-text').fill('abc');
    const sha256Abc = 'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad';
    await expect(digest).toHaveText(sha256Abc, { timeout: 20_000 });

    // File checksum runs through the same worker.
    await page.getByRole('tab', { name: 'File' }).click();
    await page.locator('input[type="file"]').first().setInputFiles({ name: 'abc.txt', mimeType: 'text/plain', buffer: Buffer.from('abc') });
    await expect(page.locator('section[aria-label="Digest"] code').first()).toHaveText(sha256Abc, { timeout: 20_000 });

    // Switch back to text and add an HMAC key.
    await page.getByRole('tab', { name: 'Text' }).click();
    await page.locator('#hash-text').fill('abc');
    await page.getByRole('switch', { name: 'Use HMAC with a secret key' }).click();
    await page.locator('#hash-hmac-key').fill('secret');
    await expect(page.locator('section[aria-label="Digest"] code').first()).not.toHaveText(sha256Abc, { timeout: 20_000 });
    await expect(page.locator('section[aria-label="Digest"]')).toContainText('HMAC-SHA-256');
  });

  test('image converter produces WebP and AVIF files in a worker', async ({ page }) => {
    test.setTimeout(90_000);
    await openTool(page, 'image-converter', 'Image converter');
    const input = page.locator('input[type="file"]').first();
    await input.setInputFiles({ name: 'gradient.png', mimeType: 'image/png', buffer: makePng(16, 16) });
    const output = page.locator('section[aria-label="Converted image"]');
    const preview = output.locator('img[alt="Converted image preview"]');
    await expect(preview).toBeVisible({ timeout: 20_000 });
    await expect.poll(async () => preview.evaluate((img) => (img as HTMLImageElement).complete && (img as HTMLImageElement).naturalWidth > 0)).toBe(true);
    await expect(output.getByText('WebP', { exact: true })).toBeVisible();

    const [webpDownload] = await Promise.all([
      page.waitForEvent('download'),
      page.getByRole('button', { name: 'Download', exact: true }).click(),
    ]);
    expect(webpDownload.suggestedFilename()).toBe('gradient.webp');
    const webpPath = await webpDownload.path();
    expect(webpPath).toBeTruthy();

    await page.getByRole('tab', { name: 'AVIF' }).click();
    await expect(output.getByText('AVIF', { exact: true })).toBeVisible({ timeout: 45_000 });
    await expect(output.getByRole('alert')).toHaveCount(0);
    await expect.poll(async () => preview.evaluate((img) => (img as HTMLImageElement).complete && (img as HTMLImageElement).naturalWidth > 0), { timeout: 20_000 }).toBe(true);
    const [avifDownload] = await Promise.all([
      page.waitForEvent('download'),
      page.getByRole('button', { name: 'Download', exact: true }).click(),
    ]);
    expect(avifDownload.suggestedFilename()).toBe('gradient.avif');
    const avifPath = await avifDownload.path();
    expect(avifPath).toBeTruthy();
    const { readFileSync } = await import('node:fs');
    const avifBytes = readFileSync(avifPath!);
    expect(avifBytes.subarray(4, 12).toString('ascii')).toMatch(/ftypavif|ftypavis/);
  });

  test('merge PDF combines two files in a worker and downloads a valid PDF', async ({ page }) => {
    test.setTimeout(90_000);
    const makePdf = async (label: string) => {
      const doc = await PDFDocument.create();
      const pageRef = doc.addPage([300, 200]);
      pageRef.drawText(label, { x: 24, y: 100, size: 18 });
      return Buffer.from(await doc.save());
    };
    const first = await makePdf('First PDF');
    const second = await makePdf('Second PDF');

    await openTool(page, 'merge-pdf', 'Merge PDFs');
    await page.locator('input[type="file"]').first().setInputFiles([
      { name: 'first.pdf', mimeType: 'application/pdf', buffer: first },
      { name: 'second.pdf', mimeType: 'application/pdf', buffer: second },
    ]);
    await expect(page.getByText('2 files ·')).toBeVisible();
    await page.getByRole('button', { name: 'Merge 2 PDFs' }).click();

    const output = page.locator('section[aria-label="Merged PDF"]');
    await expect(output.getByText('Ready', { exact: true })).toBeVisible({ timeout: 30_000 });
    const [download] = await Promise.all([
      page.waitForEvent('download'),
      output.getByRole('button', { name: 'Download PDF' }).click(),
    ]);
    expect(download.suggestedFilename()).toMatch(/^merged-\d{8}-\d{4}\.pdf$/);
    const path = await download.path();
    const { readFileSync } = await import('node:fs');
    const merged = readFileSync(path!);
    expect(merged.subarray(0, 5).toString('ascii')).toBe('%PDF-');
    expect(merged.byteLength).toBeGreaterThan(first.byteLength);
  });

  test('QR scanner reads a QR code from an uploaded image without a camera', async ({ page }) => {
    await openTool(page, 'qr-barcode-scanner', 'QR & barcode scanner');
    const gif = encodeQR('https://example.com/scanned-from-gif', 'gif', { ecc: 'medium', scale: 6, border: 2 });
    await page.locator('input[type="file"]').first().setInputFiles({
      name: 'qr.gif',
      mimeType: 'image/gif',
      buffer: Buffer.from(gif),
    });
    const results = page.locator('section[aria-label^="Results"]');
    await expect(results).toBeVisible({ timeout: 25_000 });
    await expect(results).toContainText('https://example.com/scanned-from-gif', { timeout: 30_000 });
    await expect(results).toContainText('QR code');
  });

  test('DNS lookup calls the guarded server endpoint and renders records', async ({ page }) => {
    await page.route('**/api/tools/dns-lookup/lookup', async (route) => {
      expect(route.request().method()).toBe('POST');
      const body = route.request().postDataJSON() as { name: string; types: string[] };
      expect(body.name).toBe('example.com');
      expect(body.types).toEqual(expect.arrayContaining(['A', 'MX']));
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          name: 'example.com',
          elapsedMs: 14,
          results: {
            A: ['93.184.216.34'],
            MX: [{ exchange: 'mail.example.com', priority: 10 }],
            TXT: [['v=spf1 ', '-all']],
          },
          errors: { AAAA: 'No records of this type.' },
        }),
      });
    });
    await openTool(page, 'dns-lookup', 'DNS lookup');
    await page.getByRole('button', { name: 'Look up DNS records' }).click();
    const output = page.locator('section[aria-label="Records for example.com"]');
    await expect(output).toBeVisible();
    await expect(output).toContainText('93.184.216.34');
    await expect(output).toContainText('mail.example.com');
    await expect(output).toContainText('v=spf1 -all');
    await expect(output).toContainText('No records of this type.');
    await expect(output).toContainText('14 ms');
  });

  test('timestamp converter, unit converter hash state, and QR generator output', async ({ page }) => {
    await openTool(page, 'unix-timestamp-converter', 'Unix timestamp converter');
    await page.locator('#timestamp-input').fill('1700000000');
    const converted = page.locator('section[aria-label="Converted value"]');
    await expect(converted).toContainText('2023-11-14T22:13:20.000Z');
    await expect(converted).toContainText('seconds');

    await openTool(page, 'unit-converter', 'Unit converter');
    const result = page.locator('section[aria-label="Result"]');
    await expect(result).toContainText('0.621371192');
    await page.getByRole('button', { name: 'Swap units', exact: true }).click();
    await expect(result).toContainText('1.609344');
    await expect.poll(() => new URL(page.url()).hash.startsWith('#s=')).toBe(true);
    await page.reload();
    await expect(page.locator('section[aria-label="Result"]')).toContainText('1.609344', { timeout: 10_000 });

    await openTool(page, 'qr-code-generator', 'QR code generator');
    await page.locator('#qr-text').fill('https://example.com/from-test');
    await expect(page.getByRole('img', { name: 'Generated QR code' })).toBeVisible();
    await expect.poll(async () => page.getByRole('img', { name: 'Generated QR code' }).evaluate((img) => (img as HTMLImageElement).naturalWidth > 0)).toBe(true);
    const [download] = await Promise.all([
      page.waitForEvent('download'),
      page.getByRole('button', { name: 'PNG', exact: true }).click(),
    ]);
    expect(download.suggestedFilename()).toBe('qr-example.com.png');
  });
});
