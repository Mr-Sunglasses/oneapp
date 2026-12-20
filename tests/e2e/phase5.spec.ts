import { readFile } from 'node:fs/promises';
import { crc32, deflateSync } from 'node:zlib';
import { expect, test, type Page } from '@playwright/test';
import { PDFDocument } from '@cantoo/pdf-lib';
import { openTool } from './helpers';

function pngChunk(type: string, data: Buffer): Buffer {
  const length = Buffer.alloc(4);
  length.writeUInt32BE(data.length, 0);
  const typeAndData = Buffer.concat([Buffer.from(type, 'ascii'), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(typeAndData), 0);
  return Buffer.concat([length, typeAndData, crc]);
}

/** Solid light-grey RGBA PNG, so any red mark is easy to detect. */
function makePng(width: number, height: number): Buffer {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8;
  ihdr[9] = 6;
  const raw = Buffer.alloc((width * 4 + 1) * height);
  for (let y = 0; y < height; y += 1) {
    const row = y * (width * 4 + 1);
    for (let x = 0; x < width; x += 1) raw.set([220, 220, 220, 255], row + 1 + x * 4);
  }
  return Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), pngChunk('IHDR', ihdr), pngChunk('IDAT', deflateSync(raw)), pngChunk('IEND', Buffer.alloc(0))]);
}

async function makeFillablePdf(): Promise<Buffer> {
  const doc = await PDFDocument.create();
  const page = doc.addPage([600, 800]);
  const form = doc.getForm();
  form.createTextField('fullName').addToPage(page, { x: 50, y: 700, width: 300, height: 24 });
  form.createCheckBox('agree').addToPage(page, { x: 50, y: 650, width: 20, height: 20 });
  const country = form.createDropdown('country');
  country.addOptions(['India', 'Germany']);
  country.addToPage(page, { x: 50, y: 600, width: 200, height: 24 });
  return Buffer.from(await doc.save());
}

async function download(page: Page, click: () => Promise<void>) {
  const [file] = await Promise.all([page.waitForEvent('download'), click()]);
  const path = await file.path();
  return { name: file.suggestedFilename(), bytes: await readFile(path) };
}

test.describe('Phase 5 daily-use tools', () => {
  test('discount calculator stacks discounts and tax', async ({ page }) => {
    const tool = await openTool(page, 'discount-tax-calculator', 'Discount and tax calculator');
    const result = tool.locator('section[aria-label="Result"]');
    await expect(result).toContainText('$60.00');
    await tool.getByRole('button', { name: 'Add an extra discount' }).click();
    await expect(result).toContainText('$54.00');
    await expect(result).toContainText('32.5%');
    await tool.getByRole('tab', { name: 'Tax / VAT / GST' }).click();
    await tool.getByRole('tab', { name: 'Remove tax' }).click();
    await tool.getByLabel('Price including tax').fill('118');
    await expect(result).toContainText('$100.00');
  });

  test('unit price comparison finds the best value', async ({ page }) => {
    const tool = await openTool(page, 'unit-price-comparison', 'Unit price comparison');
    const result = tool.locator('section[aria-label="Best value"]');
    await expect(result.locator('li').first()).toContainText('Large pack');
    await expect(result.locator('li').first()).toContainText('Best value');
    await expect(result).toContainText('25.0% more');
  });

  test('expense splitter settles up and remembers entries on this device', async ({ page }) => {
    const tool = await openTool(page, 'expense-splitter', 'Group expense splitter');
    const settle = tool.locator('section[aria-label="Settle up"]');
    await expect(settle).toContainText('$120.00');
    await expect(settle).toContainText('Chen');
    await expect(settle).toContainText('$40.00');
    await tool.getByLabel('Expense 2 description').fill('Taxi home');
    await page.waitForTimeout(500);
    await page.reload();
    const reloaded = await openTool(page, 'expense-splitter', 'Group expense splitter');
    await expect(reloaded.getByLabel('Expense 2 description')).toHaveValue('Taxi home');
  });

  test('file encryption round-trips a file in the browser', async ({ page }) => {
    const secret = Buffer.from(`top secret ${Date.now()}`);
    const tool = await openTool(page, 'file-encrypt', 'Encrypt and decrypt files');
    await tool.locator('input[type="file"]').setInputFiles({ name: 'notes.txt', mimeType: 'text/plain', buffer: secret });
    await tool.getByLabel('Passphrase', { exact: true }).fill('a long passphrase');
    await tool.getByLabel('Confirm passphrase').fill('a long passphrase');
    await tool.getByRole('button', { name: 'Encrypt file' }).click();
    await expect(tool.getByText('File encrypted')).toBeVisible({ timeout: 30_000 });
    const encrypted = await download(page, () => tool.getByRole('button', { name: 'Download encrypted file' }).click());
    expect(encrypted.name).toBe('notes.txt.oaenc');
    expect(encrypted.bytes.subarray(0, 5).toString('ascii')).toBe('OAENC');
    expect(encrypted.bytes.includes(secret)).toBe(false);

    await tool.locator('input[type="file"]').setInputFiles({ name: encrypted.name, mimeType: 'application/octet-stream', buffer: encrypted.bytes });
    await expect(tool.getByRole('tab', { name: 'Decrypt' })).toHaveAttribute('aria-selected', 'true');
    await tool.getByLabel('Passphrase', { exact: true }).fill('wrong passphrase');
    await tool.getByRole('button', { name: 'Decrypt file' }).click();
    await expect(tool.getByRole('alert')).toContainText('Wrong passphrase', { timeout: 30_000 });
    await tool.getByLabel('Passphrase', { exact: true }).fill('a long passphrase');
    await tool.getByRole('button', { name: 'Decrypt file' }).click();
    await expect(tool.getByText('File decrypted')).toBeVisible({ timeout: 30_000 });
    const decrypted = await download(page, () => tool.getByRole('button', { name: 'Download decrypted file' }).click());
    expect(decrypted.name).toBe('notes.txt');
    expect(decrypted.bytes.equals(secret)).toBe(true);
  });

  test('PDF form filler fills fields and keeps them readable', async ({ page }) => {
    const tool = await openTool(page, 'pdf-form-filler', 'Fill PDF forms');
    await tool.locator('input[type="file"]').setInputFiles({ name: 'application.pdf', mimeType: 'application/pdf', buffer: await makeFillablePdf() });
    await tool.getByLabel('fullName').fill('Zoë Müller');
    await tool.getByRole('switch', { name: 'agree' }).click();
    await tool.getByLabel('country').selectOption('Germany');
    await expect(tool.locator('section[aria-label="Filled form"]')).toContainText('3 / 3');
    await tool.getByLabel('fullName').fill('日本');
    await expect(tool.getByText("Can't be drawn")).toBeVisible();
    await tool.getByLabel('fullName').fill('Zoë Müller');
    await tool.locator('section[aria-label="Filled form"]').getByRole('button', { name: 'Save filled PDF' }).click();
    const filled = await download(page, () => tool.getByRole('button', { name: 'Download PDF' }).click());
    expect(filled.name).toBe('application-filled.pdf');
    const form = (await PDFDocument.load(filled.bytes)).getForm();
    expect(form.getTextField('fullName').getText()).toBe('Zoë Müller');
    expect(form.getCheckBox('agree').isChecked()).toBe(true);
    expect(form.getDropdown('country').getSelected()).toEqual(['Germany']);
  });

  test('image markup draws on the image and saves it at full size', async ({ page }) => {
    const tool = await openTool(page, 'image-annotate', 'Image markup');
    await tool.locator('input[type="file"]').setInputFiles({ name: 'screen.png', mimeType: 'image/png', buffer: makePng(400, 300) });
    const canvas = tool.locator('canvas');
    await expect(canvas).toBeVisible({ timeout: 20_000 });
    await tool.getByRole('radio', { name: 'Box' }).click();
    const box = (await canvas.boundingBox())!;
    await page.mouse.move(box.x + box.width * 0.2, box.y + box.height * 0.2);
    await page.mouse.down();
    await page.mouse.move(box.x + box.width * 0.6, box.y + box.height * 0.6, { steps: 5 });
    await page.mouse.up();
    await expect(tool.getByRole('button', { name: 'Undo' })).toBeEnabled();
    await tool.locator('section[aria-label="Save"]').getByRole('button', { name: 'Save image' }).click();
    const saved = await download(page, () => tool.getByRole('button', { name: 'Download image' }).click());
    expect(saved.name).toBe('screen-marked-up.png');
    // Decode in the page and check for the red box stroke at the top-left corner of the rectangle.
    const redPixels = await page.evaluate(async (base64) => {
      const bitmap = await createImageBitmap(new Blob([Uint8Array.from(atob(base64), (c) => c.charCodeAt(0))], { type: 'image/png' }));
      const canvas = new OffscreenCanvas(bitmap.width, bitmap.height);
      const ctx = canvas.getContext('2d')!;
      ctx.drawImage(bitmap, 0, 0);
      const { data } = ctx.getImageData(0, 0, bitmap.width, bitmap.height);
      let red = 0;
      for (let i = 0; i < data.length; i += 4) if (data[i]! > 180 && data[i + 1]! < 80 && data[i + 2]! < 120) red += 1;
      return { red, width: bitmap.width, height: bitmap.height };
    }, saved.bytes.toString('base64'));
    expect(redPixels.width).toBe(400);
    expect(redPixels.height).toBe(300);
    expect(redPixels.red).toBeGreaterThan(100);
  });
});
