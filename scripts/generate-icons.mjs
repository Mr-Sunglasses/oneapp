// Generates PWA icons from a tiny inline SVG design. Run with `pnpm check:icons`.
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const iconsDir = resolve(root, 'public/icons');
mkdirSync(iconsDir, { recursive: true });

// Neutral monochrome mark: 2×2 grid on a solid dark tile (matches the in-app Logo).
const TILE = '#18181b';
const MARK = '#fafafa';

const grid = `
  <rect x="140" y="140" width="96" height="96" rx="16" fill="${MARK}"/>
  <rect x="276" y="140" width="96" height="96" rx="16" fill="${MARK}"/>
  <rect x="140" y="276" width="96" height="96" rx="16" fill="${MARK}"/>
  <rect x="276" y="276" width="96" height="96" rx="16" fill="${MARK}"/>`;

function mark(size, { maskable = false } = {}) {
  if (maskable) {
    // Full-bleed background; the mark stays inside the 80% safe zone.
    return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 512 512">
      <rect width="512" height="512" fill="${TILE}"/>
      <g transform="translate(256 256) scale(0.72) translate(-256 -256)">${grid}
      </g>
    </svg>`;
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 512 512">
    <rect x="16" y="16" width="480" height="480" rx="96" fill="${TILE}"/>${grid}
  </svg>`;
}

const outputs = [
  ['icon-192.png', 192, false],
  ['icon-512.png', 512, false],
  ['apple-touch-icon.png', 180, false],
  ['icon-maskable-512.png', 512, true],
];

for (const [name, size, maskable] of outputs) {
  const svg = Buffer.from(mark(size, { maskable }));
  await sharp(svg).png().toFile(resolve(iconsDir, name));
  console.log(`[icons] public/icons/${name}`);
}

// Next.js also serves this as the browser tab icon.
const appIcon = Buffer.from(mark(512));
writeFileSync(resolve(root, 'src/app/icon.svg'), appIcon);
writeFileSync(resolve(root, 'public/favicon.svg'), appIcon);
console.log('[icons] src/app/icon.svg, public/favicon.svg');
