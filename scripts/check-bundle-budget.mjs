// Enforces the phone performance budget (plan section 6.7): shared first-load
// JavaScript for the home page and a tool page must be <= 200 KB gzipped.
// Next.js writes `.next/diagnostics/route-bundle-stats.json` after a build.
// Pass --allow-missing to downgrade missing routes/chunks to warnings.
import { existsSync, readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gzipSync } from 'node:zlib';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const statsPath = resolve(root, '.next/diagnostics/route-bundle-stats.json');
const BUDGET_BYTES = 200 * 1024;
const ROUTES = ['/', '/t/[slug]'];
const allowMissing = process.argv.slice(2).includes('--allow-missing');

if (!existsSync(statsPath)) {
  console.error('[budget] Missing .next/diagnostics/route-bundle-stats.json. Run `pnpm build` first.');
  process.exit(1);
}

const stats = JSON.parse(readFileSync(statsPath, 'utf8'));
let failed = false;
const report = [];

function handleMissing(message) {
  if (allowMissing) {
    console.warn(`${message} (skipped).`);
    return;
  }
  console.error(`${message}.`);
  failed = true;
}

for (const route of ROUTES) {
  const entry = stats.find((item) => item.route === route);
  if (!entry) {
    handleMissing(`[budget] Route ${route} not found in build stats`);
    continue;
  }
  const files = (entry.firstLoadChunkPaths ?? []).filter((file) => typeof file === 'string' && file.endsWith('.js'));
  if (files.length === 0) {
    handleMissing(`[budget] No JS chunks listed for ${route}`);
    continue;
  }
  let raw = 0;
  let gzip = 0;
  let measured = 0;
  let missingFiles = 0;
  for (const file of files) {
    const absolute = resolve(root, file);
    if (!existsSync(absolute)) {
      missingFiles += 1;
      continue;
    }
    const contents = readFileSync(absolute);
    raw += contents.length;
    gzip += gzipSync(contents, { level: 9 }).length;
    measured += 1;
  }
  if (missingFiles > 0) {
    handleMissing(`[budget] ${missingFiles} listed chunk file(s) for ${route} do not exist on disk`);
  }
  if (measured === 0) {
    if (missingFiles === 0) handleMissing(`[budget] None of the listed chunks for ${route} exist on disk`);
    continue;
  }
  const ok = gzip <= BUDGET_BYTES;
  if (!ok) failed = true;
  report.push({ route, files: measured, raw, gzip, ok });
}

console.log('[budget] Shared first-load JavaScript (gzip):');
for (const item of report) {
  console.log(
    `  ${item.ok ? 'PASS' : 'FAIL'}  ${item.route.padEnd(14)} ${(item.gzip / 1024).toFixed(1)} KB gzip (${(item.raw / 1024).toFixed(1)} KB raw, ${item.files} chunks)`,
  );
}
if (report.length === 0) {
  if (!allowMissing) {
    console.error('[budget] No routes were measured; check the stats format.');
    process.exit(1);
  }
  console.warn('[budget] No routes were measured (allowed by --allow-missing).');
}
if (failed) {
  console.error(`[budget] Budget check failed: missing expected routes/chunks or over the ${BUDGET_BYTES / 1024} KB gzip per page limit.`);
  process.exit(1);
}
