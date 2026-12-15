// Licence allow-list check (plan section 11): permissive dependencies only.
// Runs `pnpm licenses list --prod --json` and fails on anything outside the
// allow-list unless the package is an explicitly reviewed exception below.
import { execFileSync } from 'node:child_process';

const PERMISSIVE = new Set(['MIT', 'Apache-2.0', 'BSD-2-Clause', 'BSD-3-Clause', 'ISC', '0BSD', 'CC0-1.0', 'Unlicense']);

// Explicit, reviewed exceptions. Keep this list short and documented.
const EXCEPTIONS = [
  {
    match: /^(@img\/sharp(?:-|$)|sharp$)/,
    licence: 'LGPL-3.0-or-later',
    reason: 'Sharp/libvips: Next.js optional image optimiser (unused; images are unoptimized) and the build-time icon generator. Not part of tool code.',
  },
  {
    match: /^argparse$/,
    licence: 'Python-2.0',
    reason: 'Permissive Python Software Foundation licence; transitive dependency of the yaml package CLI. Not copyleft.',
  },
  {
    match: /^sax$/,
    licence: 'BlueOak-1.0.0',
    reason: 'Permissive OSI-approved Blue Oak Model Licence; transitive dependency of svgo (XML parser). Not copyleft.',
  },
  {
    match: /^caniuse-lite$/,
    licence: 'CC-BY-4.0',
    reason: 'Browser compatibility data consumed by browserslist; attribution data, not application code.',
  },
  {
    match: /^mediabunny$/,
    licence: 'MPL-2.0',
    reason: 'Pre-approved for Phase 4 media tools as an unmodified dependency (file-level copyleft).',
  },
  {
    match: /^ua-parser-js$/,
    licence: 'AGPL-3.0-or-later',
    reason: 'User-agent parser tool dependency; v2 is AGPL-3.0-or-later. Reviewed and accepted; see README third-party licence note.',
  },
];

function normalise(expr) {
  return expr.trim().replace(/^\(|\)$/g, '');
}

function isAllowedExpression(expr) {
  const cleaned = expr.trim();
  // OR: any branch may be permissive. AND: every part must be permissive.
  if (/\s+OR\s+/.test(cleaned) && !/\s+AND\s+/.test(cleaned)) {
    return cleaned.split(/\s+OR\s+/).some((part) => isAllowedExpression(normalise(part)));
  }
  if (/\s+AND\s+/.test(cleaned)) {
    return cleaned.split(/\s+AND\s+/).every((part) => isAllowedExpression(normalise(part)));
  }
  return PERMISSIVE.has(normalise(cleaned));
}

let raw;
try {
  raw = execFileSync('pnpm', ['licenses', 'list', '--prod', '--json'], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
} catch (error) {
  console.error('[licenses] Could not run `pnpm licenses list --prod --json`. Run `pnpm install` first.');
  console.error(error.stderr?.toString?.() || error.message);
  process.exit(1);
}

const groups = JSON.parse(raw);
const failures = [];
const exceptionUse = [];
let packageCount = 0;

for (const [licence, packages] of Object.entries(groups)) {
  for (const pkg of packages) {
    packageCount += 1;
    if (isAllowedExpression(licence)) continue;
    const exception = EXCEPTIONS.find((entry) => entry.match.test(pkg.name) && entry.licence === licence);
    if (exception) {
      exceptionUse.push(`${pkg.name}@${pkg.versions?.join(',')} (${licence})`);
      continue;
    }
    failures.push(`${pkg.name}@${pkg.versions?.join(',')} — ${licence}`);
  }
}

if (failures.length > 0) {
  console.error('[licenses] Disallowed production dependency licences:');
  for (const failure of failures) console.error(`  - ${failure}`);
  console.error('Use a permissively licensed alternative, or add a reviewed exception to scripts/check-licenses.mjs.');
  process.exit(1);
}

console.log(`[licenses] OK: ${packageCount} production packages checked; allow-list passed.`);
if (exceptionUse.length > 0) {
  console.log(`[licenses] Reviewed exceptions in use: ${[...new Set(exceptionUse)].join('; ')}`);
}
