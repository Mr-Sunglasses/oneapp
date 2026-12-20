# OneApp

[![CI](https://github.com/Mr-Sunglasses/oneapp/actions/workflows/ci.yml/badge.svg)](https://github.com/Mr-Sunglasses/oneapp/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](./LICENSE)

A self-hosted, **mobile-first** essentials toolbox: small everyday tools in one installable web app and one Docker container.
Most tools run entirely in your browser, so files and text never leave the device. The full plan and milestone tracker live in
[`docs/plan.md`](./docs/plan.md); Phase 0 decisions are in [`docs/phase-0.md`](./docs/phase-0.md).

**Project links:** [GitHub repository](https://github.com/Mr-Sunglasses/oneapp) ·
[Issues](https://github.com/Mr-Sunglasses/oneapp/issues) ·
[GHCR image](https://github.com/Mr-Sunglasses/oneapp/pkgs/container/oneapp) (`docker pull ghcr.io/mr-sunglasses/oneapp:latest`)

> **Status (2026-12-20):** Phases 1–4 complete (**100 of 100 planned tools**) plus the first Phase 5 batch, so **106 tools** are live, with a mobile shell and shared
> tool components, SQLite-backed expiring pastebin/URL shortener/file drop, self-hosted OCR/qpdf/HEIC assets, PWA install/offline support,
> per-request nonce CSP, link/text/file share target, Docker image, CI and tests. The UI is a neutral, flat public-utility design with a
> monochrome logo/icon and a single System/Light/Dark theme toggle; there are no accounts, favourites, recents or settings pages. Shared
> first-load JS is 178.9 KB gzip home / 182.1 KB gzip tool page (budget 200 KB). Real-device sign-off on a physical iPhone and Android
> phone and the Lighthouse mobile performance target are still pending; see “Known gaps” below.

## What is in this build

| # | Tool | Runs | Notes |
|---|---|---|---|
| 1 | QR code generator | Browser | SVG + PNG, error correction, quiet zone, system share |
| 2 | QR & barcode scanner | Browser | Rear camera, torch where supported, image upload, paste image; WASM self-hosted |
| 5 | Word and character counter | Browser | Grapheme/word/sentence segmentation with `Intl.Segmenter`, reading time |
| 7 | Text diff | Browser | Unified view on phones, CodeMirror merge view on desktop, patch download |
| 16 | JSON formatter and validator | Browser | Format/minify, sort keys, precise line/column errors |
| 23 | Base64 text encoder/decoder | Browser | UTF-8, standard and URL-safe alphabets |
| 30 | Password and passphrase generator | Browser | `crypto.getRandomValues`, entropy meter, 256-word passphrases; never persisted |
| 32 | UUID, ULID and NanoID generator | Browser | UUID v4/v7, Crockford ULID, configurable NanoID in bulk |
| 33 | Hash, HMAC and file checksum | Browser | MD5, SHA-1, SHA-256, SHA-512, SHA3-256; text and streamed files in a worker |
| 40 | Image converter | Browser | PNG, JPEG, WebP and AVIF (libavif/WASM) in a worker, phone-safe size caps |
| 51 | Merge PDFs | Browser | Reorder/remove, merge in a worker, download or share; 30 files / 80 MB cap |
| 65 | Unix timestamp converter | Browser | Seconds/ms auto-detect, local/UTC/ISO, relative time, live clock |
| 71 | Unit converter | Browser | Length, mass, temperature, area, volume, speed, time, data size, pressure |
| 83 | DNS lookup | **Server** | A, AAAA, MX, TXT, NS, CNAME, SOA, CAA, SRV; one guarded, rate-limited endpoint |

### Phase 2 additions (36 more, 50 total)

| Tool | Notes |
|---|---|
| Case converter | lower/UPPER/Title/Sentence/camel/Pascal/snake/kebab/CONSTANT |
| Line tools | sort, dedupe, trim, reverse, remove empty, number lines, numeric/case-insensitive sorting |
| Find and replace | literal or regex, flags, `$1`/`$<name>` capture groups, match count |
| Lorem ipsum generator | deterministic seeded paragraphs/sentences, word count, regeneration |
| Slug generator | Unicode transliteration, hyphen/underscore, length cap |
| Hidden character inspector | zero-width/control/non-breaking characters highlighted, cleaned copy |
| Scratchpad | local autosave under a versioned key, counts, export |
| URL encoder and parser | component/full encode, decode, protocol/host/path/query/fragment breakdown |
| HTML entities | safe encode/decode for named and numeric entities |
| Number base converter | base 2–36 via BigInt, common-base output, huge integers |
| Colour converter | HEX/RGB/HSL parsing and conversion, live picker |
| Contrast checker | WCAG AA/AAA ratios with pass/fail and sample |
| Gradient generator | linear/radial, multiple stops, live CSS and download |
| Percentage calculator | percent-of, what-percent, change, add/subtract with steps |
| Tip and bill splitter | tip, total, per-person, rounding, currency |
| Data size calculator | decimal/binary units and transfer-time estimates |
| Regex tester | global matches, indexes, numbered and named groups; timeout-guarded worker with truncation indicator |
| Docker run to Compose | common flags mapped to Compose YAML with warnings |
| Base64 file and data URI | encode files up to 15 MB, decode Base64/data URIs, image preview |
| JWT decoder and verifier | decode header/payload/claims; verify HS256/384/512 locally |
| JSON/YAML/TOML/XML converter | convert structured data between four formats |
| CSV/JSON converter | convert with header handling and a table preview |
| Password strength checker | zxcvbn score, crack-time estimate, feedback and suggestions |
| TOTP / 2FA code generator | RFC 6238 codes with countdown, SHA1/256/512, 6–8 digits |
| Random number, dice and picker | secure random numbers, dice, coin flips, list winner |
| Text encrypt/decrypt | AES-256-GCM + PBKDF2-SHA-256 (600,000 iterations; legacy 150k payloads decrypt), local only |
| Markdown editor | live GFM preview, DOMPurify sanitising, sandboxed iframe, HTML export |
| IPv4/IPv6 subnet calculator | CIDR network, mask, range, broadcast, host counts |
| Meta/Open Graph generator | title, description, canonical, OG and Twitter/X tags with escaping |
| JSON to TypeScript types | JSON input converted to TypeScript interfaces or type aliases (`json-to-ts`) |
| JSONPath tester | JSONPath expressions against JSON with every match shown (`jsonpath-plus`, safe evaluator) |
| SQL formatter | dialect-aware keywords, indentation and casing choices (`sql-formatter`) |
| Code formatter | JavaScript, TypeScript, JSON, CSS, HTML and Markdown via Prettier standalone in a worker |
| Timezone converter and meeting planner | time-zone conversion and overlapping working hours (`Intl` + `@date-fns/tz`) |
| Date calculator | date differences, add/subtract days and months, age, business days (`date-fns`) |
| Cron expression explainer | plain-English explanation and next run times (`cronstrue` + `cron-parser`) |

### Phase 3 additions (34 more, 84 total)

| Tool | Runs | Notes |
|---|---|---|
| Image compressor | Browser | JPEG/WebP/PNG compression with before/after size comparison |
| Batch image resizer | Browser | resize many photos; download individually or as a ZIP (`fflate`) |
| Crop, rotate and flip images | Browser | touch-friendly crop/rotate/flip (`react-image-crop`) |
| EXIF viewer and metadata remover | Browser | inspect camera/GPS metadata; strip it by re-encoding (`exifr`) |
| Blur, pixelate and redact images | Browser | black bars, pixelation or blur, processed locally |
| Favicon and app-icon generator | Browser | favicons, Apple touch icons and PWA icons as a ZIP (`fflate`) |
| SVG optimizer | Browser | minify SVG with `svgo/browser`, keeping viewBox-safe previews |
| SVG to PNG or JPG | Browser | render SVG markup to PNG/JPEG at a chosen size |
| Split PDF | Browser | extract ranges, split every N pages, or save each page |
| Organize PDF pages | Browser | reorder, rotate and delete pages |
| Images to PDF | Browser | combine PNG/JPEG/WebP/AVIF/GIF images in order |
| PDF to images | Browser | render pages with `pdfjs-dist` and a vendored PDF.js worker |
| PDF page numbers and watermark | Browser | page numbers and watermarks (`@cantoo/pdf-lib`) |
| PDF metadata | Browser | view, edit or strip document properties |
| Sign PDF | Browser | draw and place a signature; finger drawing on phones |
| Domain lookup (RDAP) | **Server** | RDAP only via guarded `safeFetch` |
| SSL certificate checker | **Server** | issuer, validity, SANs and trust status via `node:tls` |
| HTTP check | **Server** | status code, response time, redirects and headers |
| Redirect tracer | **Server** | trace every redirect hop to the final destination |
| Link preview | **Server** | title, description, Open Graph, Twitter Card, canonical and favicon metadata |
| What's my IP | **Server** | IP as seen by the server, IPv4/IPv6 classification; no outbound call |
| Email DNS check | **Server** | MX, SPF, DMARC and DKIM records via `node:dns` |
| Emoji and symbol picker | Browser | search/browse by category or keyword; copy char, codepoints or HTML entities |
| Text, hex, binary and escape converter | Browser | UTF-8 between text, hex, binary, Unicode escapes and punycode |
| Bcrypt / Argon2 hash and verify | Browser | hash and verify in a background worker (`hash-wasm`) |
| RSA, ECDSA and Ed25519 key generator | Browser | PEM + OpenSSH public key; Web Crypto needs HTTPS |
| X.509 certificate and CSR decoder | Browser | subject, issuer, validity, SANs, key usage and fingerprints (`@peculiar/x509`) |
| Color palette and shade generator | Browser | shades, tints, tones, harmonies and CSS variables |
| CSS unit converter | Browser | px, rem, em, pt, pc, in, cm, mm, q and percent with context sizes |
| Timer, stopwatch and Pomodoro | Browser | countdown timer, lap stopwatch and Pomodoro sessions |
| World clock | Browser | live local time, date, GMT offset and day difference in cities |
| Scientific calculator | Browser | functions/constants with a phone keypad and safe `mathjs/number` allowlist |
| Loan and compound-interest calculator | Browser | payments, total interest, amortization schedule and compound projection |
| User-agent parser | Browser | browser, engine, OS, device and CPU details (`ua-parser-js` 2.x) |

### Phase 4 additions (16 more, 100 total)

| Tool | Runs | Notes |
|---|---|---|
| Wi-Fi QR card | Browser | printable Wi-Fi join QR card; password never leaves the device |
| Barcode generator | Browser | EAN-13/8, UPC-A, Code 128/39, Data Matrix, PDF417 as PNG or SVG (`bwip-js`) |
| HEIC to JPG, PNG or WebP | Browser | browser-side HEIC/HEIF decode with self-hosted WASM (`@keeratita/heic-converter`, MIT) |
| Image to text (OCR) | Browser | on-device OCR with self-hosted `tesseract.js` worker, core and fast English model (`public/ocr`) |
| Protect or unlock PDF | Browser | password-protect or unlock PDFs with self-hosted qpdf WASM (`qpdf-run`, `public/qpdf`) |
| Currency Converter | **Server** | daily European Central Bank reference rates via guarded `safeFetch`, cached 12 h server-side |
| Encrypted pastebin | **Server+storage** | AES-GCM encrypted in the browser, key in URL `#` fragment, ciphertext in SQLite under `DATA_DIR` |
| URL shortener | **Server+storage** | expiring `/s/<code>` links in SQLite; risk-flagged, off unless `ALLOW_ABUSE_TOOLS=on` |
| Expiring file drop | **Server+storage** | `/f/<uuid>` download links with `/api/file-drop/upload`, expiry and size cap; off unless `ALLOW_ABUSE_TOOLS=on` |
| Voice recorder | Browser | microphone recording, preview, download or share |
| Screen recorder | Browser | desktop-only screen/window/tab recording with download |
| Webcam and microphone test | Browser | camera preview and live microphone level meter; needs HTTPS |
| Video editor | Browser | trim, mute, convert MP4/WebM, extract WAV, make GIF (`mediabunny` + `gifenc`) |
| Audio converter and trimmer | Browser | waveform, trim and export WAV, plus MP3/OGG/FLAC where supported (`mediabunny` + Web Audio) |
| Create and extract ZIP files | Browser | build or extract ZIP archives locally (`fflate`) |
| File type identifier and hex viewer | Browser | real type from magic bytes plus hex/ASCII dump (`file-type`) |

### Phase 5 additions (6 more, 106 total)

| Tool | Runs | Notes |
|---|---|---|
| Discount and tax calculator | Browser | stacked discounts, add or remove sales tax/VAT/GST, original price from a sale price |
| Unit price comparison | Browser | best value per 100 g, kg, L, fl oz or item across pack sizes and multipacks |
| Group expense splitter | Browser | who paid what, partial splits and the fewest settle-up payments; saved on the device only |
| Encrypt and decrypt files | Browser | chunked AES-256-GCM + PBKDF2 (600k) `.oaenc` files; the file name is encrypted too |
| Fill PDF forms | Browser | text, checkbox, dropdown and radio fields by page; optional flatten; share-in from the phone |
| Image markup | Browser | arrows, boxes, circles, pen, highlighter, numbered steps and text; full-resolution PNG/JPEG |

**Storage and uploads:** encrypted pastebin, URL shortener and file drop share `src/lib/server/server-storage.ts` (built-in
`node:sqlite` + WAL under `DATA_DIR/oneapp.sqlite`, with an hourly expiry sweep and per-read expiry cleanup; uploaded drop files live
under `DATA_DIR/file-drops`). Size limits are `PASTE_MAX_BYTES` (256 KiB default), `FILEDROP_MAX_BYTES` (25 MiB per file default)
and `FILEDROP_MAX_TOTAL_BYTES` (1 GiB total across unexpired drops default, clamped to 1 MiB–1 TiB; uploads that would exceed the
quota are rejected with HTTP 507, and expired drops are cleaned before the quota check). Downloads from `/f/<id>` are rate limited
per IP (120/min) with a small global concurrency cap, and release their slot when the stream finishes, errors or is cancelled. URL
shortener and file drop are `risk: 'abuse'` and remain hidden and 404 unless `ALLOW_ABUSE_TOOLS=on`. The encrypted pastebin is always
available when server tools are on because the server only stores unreadable ciphertext; its decryption key stays in the URL fragment.

**Self-hosted OCR, qpdf and HEIC assets:** `public/ocr/` (tesseract.js worker, core and `eng.traineddata.gz` fast model, Apache-2.0),
`public/qpdf/` (qpdf-run worker/glue and qpdf 11.10 WASM, MIT + Apache-2.0) and `public/heic/` (`heic-decoder.wasm`, MIT) keep heavy
engines same-origin, offline-capable and CSP-safe. Each folder has its own README and licence files.

Shared by every tool:

- **Phone-first shell:** bottom tabs (Home, Search, All tools, Theme), desktop collapsible sidebar (Home, categories and theme toggle),
  `Cmd/Ctrl+K` command palette, full-screen search on phones, bottom-sheet dialogs that close on the system back gesture, safe-area/DVH layout.
- **“Paste anything” search:** paste a link and get the QR generator (plus roadmap suggestions); JSON → formatter; JWT → decoder suggestion;
  timestamps, colours and Base64 are recognised too.
- **Tool components that bake in mobile behaviour:** `ToolShell`, `ActionBar` (sticky, wraps instead of scrolling), `ResponsiveDialog`,
  `FileDropzone`, `OutputPanel`, `CopyButton`, `DownloadButton`, `ShareButton`, `PasteButton`, lazy `CodeEditor`, lazy `MergeEditor`.
- **Capability notices** for HTTPS, camera and desktop-only requirements; plain HTTP is detected and explained.
- **Theme toggle only:** System → Light → Dark in the shell, persisted in versioned `localStorage`; the default theme can come from `CONFIG_FILE`.
  There are no favourites, recents, settings page or export/import, so one public instance works for many people with no shared personal state.
- **Installable PWA:** manifest, maskable icons, shortcuts, link/text/file share target, service worker with offline for visited tools and an explicit
  “new version available” prompt.
- **Runtime configuration only:** no `NEXT_PUBLIC_` variables; one image works for many deployments.
- **Privacy enforced by policy:** per-request nonce CSP (`script-src 'self' 'nonce-…' 'strict-dynamic' 'wasm-unsafe-eval'`, no
  `'unsafe-inline'` for scripts; CSP and `x-nonce` come from `proxy.ts` and `next.config.ts` emits no CSP), `connect-src 'self'`,
  `img-src 'self' data: blob:`, no third-party requests; smoke tests fail on any CSP violation, cross-origin request or external asset.
- **Hardened server path:** a single server-tool dispatcher with auth, per-IP/global rate limits, concurrency cap, body cap, timeout
  and Zod validation; the SSRF-safe fetch module with tests is used by the server lookups and ECB currency rates.
- **Storage safety:** encrypted pastebin, URL shortener and file drop use built-in SQLite (`node:sqlite`) with WAL, hourly expiry
  sweep and per-read cleanup; file downloads are served as attachments with `nosniff` and a sandbox CSP. Abuse-flagged tools stay off by default.

## Quick start (Docker)

```bash
docker compose up -d --build
# open http://localhost:3000
```

For phone use, **serve it over HTTPS** — camera, clipboard paste, Web Crypto, offline mode and installing to the home screen all need a
secure context. The in-app guide at `/docs/https` has Caddy, nginx, Traefik and Tailscale snippets.

The compose file follows the plan: non-root image, read-only root filesystem, `/tmp` and `/app/.next/cache` tmpfs, all capabilities
dropped, `no-new-privileges`, a `/data` volume for pastebin/short-link/file-drop storage, and a health check on `/api/health`.

```yaml
services:
  oneapp:
    build: .
    image: oneapp:1
    ports: ["127.0.0.1:3000:3000"] # put an HTTPS reverse proxy in front
    environment:
      SERVER_TOOLS: "on"          # off = browser-only instance
      AUTH_MODE: "none"           # none | password | proxy
      AUTH_SCOPE: "server-tools"  # all | server-tools
      TRUST_PROXY_HOPS: "1"
    volumes: ["oneapp-data:/data"]
    read_only: true
    tmpfs: ["/tmp", "/app/.next/cache"]
    cap_drop: [ALL]
    security_opt: ["no-new-privileges:true"]
    restart: unless-stopped
volumes: { oneapp-data: {} }
```

Published images live at `ghcr.io/mr-sunglasses/oneapp` (tags `:1`, `:1.x`, `:1.x.y`, `:latest`); replace `build` in compose with
`image: ghcr.io/mr-sunglasses/oneapp:latest`. Pushing a `v*.*.*` tag runs `.github/workflows/release.yml`, which builds and pushes
multi-arch amd64/arm64 images to GHCR. The build is multi-stage on `node:26-slim` via Buildx.

## Local development

Requirements: Node 22+ (Node 24/26 tested) and pnpm 12 (`npm install -g pnpm@12.29.0`; Node 26 no longer bundles corepack, so on
older Node versions use `corepack enable && corepack prepare pnpm@12.29.0 --activate` instead).

```bash
pnpm install
pnpm dev            # http://localhost:3000 (Turbopack)
pnpm build          # production build (Turbopack)
pnpm start          # serve the production build
```

Common checks:

| Command | What it does |
|---|---|
| `pnpm typecheck` | TypeScript strict check |
| `pnpm lint` | ESLint (Next core-web-vitals + TypeScript) |
| `pnpm test` | Vitest: 139 files, 1087 tests — every tool's `logic.ts`, registry contract, server tool handlers, SQLite storage, SSRF, auth, rate limiting, DNS handler, theme storage/config |
| `pnpm test:smoke` | Playwright smoke suite for every tool in each configured profile |
| `pnpm test:e2e` | Full Playwright suite: smoke, navigation, flows, phase-2/phase-3/phase-4/phase-5, share-in, phone acceptance, offline |
| `pnpm check:licenses` | Production dependency licence allow-list |
| `pnpm build && pnpm check:budget` | Shared first-load JS budget (≤ 200 KB gzip) from the build stats |
| `pnpm new-tool <slug>` | Scaffold a new tool folder and wire the registry + loader |
| `pnpm check:icons` | Regenerate PWA icons from the inline SVG design (uses dev-only `sharp`) |
| `pnpm hash-password` | Generate `AUTH_PASSWORD_HASH` + `SESSION_SECRET` for password mode |

Playwright profiles in `playwright.config.ts`: `desktop` (Chromium 1280 × 900), `phone-chromium` (360 × 800, mobile + touch) and
`phone-webkit` (360 × 780, iPhone UA). Install browsers with `pnpm exec playwright install --with-deps chromium webkit`.

> On this arm64 dev container only Chromium could run (`phone-webkit` needs system libraries that require root), so the WebKit profile is
> wired into CI (`ubuntu-latest`, `--with-deps`) but was not executed locally. All other projects and specs were run here.

## Configuration

All configuration is read from environment variables at runtime (see `.env.example` and `src/lib/server/config.ts`).

| Group | Variables |
|---|---|
| Tools | `SERVER_TOOLS` (`on`/`off`), `ENABLED_TOOLS`, `DISABLED_TOOLS`, `DISABLED_CATEGORIES`, `ALLOW_ABUSE_TOOLS` |
| Access | `AUTH_MODE` (`none`/`password`/`proxy`), `AUTH_PASSWORD_HASH` or `AUTH_PASSWORD`, `SESSION_SECRET`, `SESSION_TTL_HOURS`, `SESSION_VERSION`, `AUTH_SCOPE` (`all`/`server-tools`), `AUTH_PROXY_HEADER` |
| Network | `TRUST_PROXY_HOPS`, `CLIENT_IP_HEADER`, `ALLOW_PRIVATE_TARGETS`, `RATE_LIMIT_PER_MIN`, `GLOBAL_RATE_LIMIT_PER_MIN`, `GLOBAL_CONCURRENCY`, `DNS_RESOLVERS` |
| Storage | `DATA_DIR`, `PASTE_MAX_BYTES`, `FILEDROP_MAX_BYTES`, `FILEDROP_MAX_TOTAL_BYTES` |
| Other | `APP_NAME`, `APP_VERSION`, `LOG_LEVEL`, `CONFIG_FILE`, `BASE_PATH`, `SEARCH_INDEXING` |

`ALLOW_ABUSE_TOOLS=on` is required to expose URL shortener and file drop (default off). `DATA_DIR` (default `/data`) holds
`oneapp.sqlite` and `drops/`; the hourly expiry sweep and per-read cleanup remove expired pastes, short links and files.

### Access modes

- **`none` (default):** public. Put it behind a VPN or reverse-proxy auth if it should not be public. `AUTH_SCOPE=server-tools` is the
  safe default for a public browser-tools-only instance; set `SERVER_TOOLS=off` to remove the server API entirely.
- **`password`:** one shared password. Run `pnpm hash-password`, set `AUTH_PASSWORD_HASH` and `SESSION_SECRET` (≥ 16 chars), or set
  the plaintext `AUTH_PASSWORD` (at least 8 characters) instead — convenient when a platform such as Umbrel supplies a per-install
  `$APP_PASSWORD` secret. OneApp derives a scrypt hash in memory from `AUTH_PASSWORD` once and compares with the normal
  `verifyPassword` / `timingSafeEqual` path; the password itself is never logged. If both are set, `AUTH_PASSWORD_HASH` wins and a
  one-time warning is logged. Sessions
  are signed HttpOnly cookies valid for `SESSION_TTL_HOURS` (default 720 = 30 days, clamped 1–8760), used for both the token `exp`
  and cookie `maxAge`. Logout clears the browser cookie only; to revoke every outstanding session server-side, either bump
  `SESSION_VERSION` (default `"1"`) or rotate `SESSION_SECRET` — both sign everyone out, but bumping the version keeps the same
  secret. Tokens issued before `SESSION_VERSION` existed are treated as version `"1"`. With `AUTH_SCOPE=server-tools` browser tools
  stay public and only server tool pages/APIs require sign-in; with `all`, everything except `/login` and `/docs` requires sign-in.
- **`proxy`:** trust `AUTH_PROXY_HEADER` (default `Remote-User`) from Authelia, Authentik or similar. Make sure the proxy strips any
  client-supplied copy of that header.

Auth is checked in `proxy.ts` **and** repeated inside the server-tool guard. Disabled or unknown tools return 404 from both places.
The login endpoint has its own rate limit.

### Sub-path hosting

Set `BASE_PATH` (for example `/oneapp`) as a Docker build argument **and** runtime environment variable. A subdomain is recommended;
`manifest.webmanifest`, the service worker scope, share landing links and prefill links prefix the base path. Sub-path behaviour has not
been verified on a real deployment (see Known gaps).

### Theme config file

Mount a JSON file and point `CONFIG_FILE` at it for the default theme:

```json
{ "theme": "system" }
```

## HTTPS is effectively required

Without HTTPS (or localhost), browsers disable the camera, microphone, clipboard read, Web Crypto and service workers, and refuse to
install the PWA. OneApp detects this and shows notices on the tools that need it. The `/docs/https` page in the app and the compose
snippet above are the starting point for Caddy/nginx/Traefik/Tailscale setup.

## Production deployment

- **Run behind an HTTPS reverse proxy** (Caddy, nginx, Traefik). Camera, microphone, clipboard paste, Web Share and the service
  worker all require a secure context. Set HSTS at the proxy (`Strict-Transport-Security: max-age=63072000; includeSubDomains`).
- **Set `TRUST_PROXY_HOPS` to the exact number of proxies** in front of the container (one reverse proxy → `TRUST_PROXY_HOPS=1`).
  The trust model has two failure modes: with `TRUST_PROXY_HOPS≥1` and a directly exposed port, clients can spoof `X-Forwarded-For`
  and bypass or poison per-IP rate limits — keep the published port on loopback as in `docker-compose.yml`. With
  `TRUST_PROXY_HOPS=0`, forwarded headers are ignored, which is safe when directly exposed, but Next.js route handlers do not expose
  the socket remote address, so all direct clients collapse into a single shared rate-limit bucket (one client can exhaust the limit
  for everyone); the server logs a one-time startup warning when `TRUST_PROXY_HOPS=0` and server tools are enabled. Recommended:
  reverse proxy in front + `TRUST_PROXY_HOPS` set to the actual proxy count (usually `1`).
- **`AUTH_MODE=proxy` must only be used when the app is unreachable except through the auth proxy.** The trusted header (default
  `Remote-User`) is otherwise spoofable. Have the proxy strip any client-supplied copy of it.
- **Set a random `SESSION_SECRET`** (e.g. `openssl rand -base64 32`) and generate `AUTH_PASSWORD_HASH` with `pnpm hash-password` for
  password mode. Set `SESSION_TTL_HOURS` (default 720 = 30 days, max 8760) if sessions should expire sooner. Changing
  `SESSION_SECRET` signs everyone out; alternatively bump `SESSION_VERSION` to invalidate all existing tokens without rotating the
  secret. Logout only clears the browser cookie, so server-side revocation means bumping `SESSION_VERSION` (or rotating the secret).
- **Persist and back up `/data`.** Mount a volume at `/data`; it holds `oneapp.sqlite` and `file-drops/`. Copying that volume (with the
  app stopped, or using SQLite's online backup while running) preserves encrypted pastes, short links and drop files. Expired rows
  and drop files are swept hourly, and quota checks clean expired drops first.
- **Abuse-flagged tools are off by default.** The URL shortener and file drop are hidden and return 404 unless
  `ALLOW_ABUSE_TOOLS=on`; enable them only if you accept the abuse risk. The file drop enforces `FILEDROP_MAX_BYTES` per file,
  `FILEDROP_MAX_TOTAL_BYTES` (default 1 GiB, clamp 1 MiB–1 TiB) across unexpired drops (HTTP 507 when full), and per-IP/concurrency
  limits on `/f/<id>` downloads.
- **Pull the image** with `docker pull ghcr.io/mr-sunglasses/oneapp:latest` (pinned version tags also available).

## Exposing OneApp publicly (Cloudflare Tunnel / reverse proxy)

OneApp is often exposed through a Cloudflare Tunnel on a home server (for example Umbrel) with the platform's own login disabled.
Recommended settings for that setup:

```dotenv
SERVER_TOOLS=on
AUTH_MODE=password                 # or proxy if an auth proxy injects Remote-User
AUTH_SCOPE=server-tools            # browser tools stay public; server lookups require sign-in
# Choose one:
# AUTH_PASSWORD_HASH='scrypt$...' # from `pnpm hash-password` (preferred; wins if both are set)
AUTH_PASSWORD=${APP_PASSWORD}      # plaintext alternative, minimum 8 characters, never logged
SESSION_SECRET=<at least 16 random characters>   # e.g. openssl rand -base64 32
SEARCH_INDEXING=off                # default: robots.txt Disallow: /, X-Robots-Tag and meta robots noindex,nofollow
```

Details and caveats:

- **`AUTH_PASSWORD`** accepts a plaintext password (minimum 8 characters) as an alternative to `AUTH_PASSWORD_HASH`. It is derived
  once into an in-memory scrypt hash and verified with the same timing-safe path. A shorter value logs a one-time error and sign-in
  returns HTTP 503; the password is never written to logs.
- **`CLIENT_IP_HEADER`** (optional, e.g. `cf-connecting-ip`, `x-real-ip`, `true-client-ip`) names a single-IP header to use for client
  IP extraction and per-IP rate limits. **Only set this when every request passes through a proxy that overwrites that header** —
  Cloudflare sets `CF-Connecting-IP` at the edge, but on a directly reachable or non-proxy deployment clients can spoof the header and
  bypass rate limits. Invalid or missing values fall back to the X-Forwarded-For/`TRUST_PROXY_HOPS` logic. When set, the
  `TRUST_PROXY_HOPS=0` warning is suppressed and `TRUST_PROXY_HOPS` is not used for the client IP.
- **`TRUST_PROXY_HOPS`** must match the exact number of reverse proxies appending `X-Forwarded-For` when `CLIENT_IP_HEADER` is not
  set (Caddy/nginx/Traefik in front of the container → `1`). Keep the container port bound to `127.0.0.1` so clients cannot bypass
  the proxy and spoof `X-Forwarded-For`.
- **`SEARCH_INDEXING`** defaults to `off`: `robots.txt` returns `Disallow: /`, every proxied response carries
  `X-Robots-Tag: noindex, nofollow`, and pages render `<meta name="robots" content="noindex,nofollow">`. Set `SEARCH_INDEXING=on` to
  opt in to search-engine indexing.
- In `AUTH_MODE=proxy`, whatever terminates the connection must strip any client-supplied `Remote-User` header and only the auth
  proxy may set it (the nginx snippet below strips it by default).

### Cloudflare Tunnel (`cloudflared`)

`~/.cloudflared/config.yml` (run with `cloudflared tunnel --config ~/.cloudflared/config.yml run`, with OneApp listening on
`127.0.0.1:3000`):

```yaml
tunnel: <tunnel-id>
credentials-file: /root/.cloudflared/<tunnel-id>.json
ingress:
  - hostname: oneapp.example.com
    service: http://127.0.0.1:3000
  - service: http_status:404
```

Set `CLIENT_IP_HEADER=cf-connecting-ip` so per-IP limits use the real client address instead of cloudflared's loopback address.
Cloudflare overwrites `CF-Connecting-IP` at its edge. If you do not use `CLIENT_IP_HEADER`, run cloudflared as the only path into the
app and set `TRUST_PROXY_HOPS=1` (cloudflared appends `X-Forwarded-For`).

### Caddy

```caddyfile
oneapp.example.com {
    encode zstd gzip
    header Strict-Transport-Security "max-age=63072000; includeSubDomains"
    reverse_proxy 127.0.0.1:3000 {
        header_up X-Forwarded-Proto {scheme}
        header_up X-Forwarded-Host {host}
        # If Caddy also terminates auth, strip any client-supplied header first:
        header_up -Remote-User
    }
}
```

Caddy sets `X-Forwarded-For` and overwrites client-supplied values; use `TRUST_PROXY_HOPS=1` (or set `CLIENT_IP_HEADER=cf-connecting-ip`
only if Caddy sits behind Cloudflare and preserves that header).

### nginx

```nginx
server {
    listen 443 ssl;
    http2 on;
    server_name oneapp.example.com;

    # ssl_certificate / ssl_certificate_key ...
    client_max_body_size 30m;

    location / {
        proxy_pass http://127.0.0.1:3000;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_set_header X-Forwarded-Host $host;
        proxy_set_header X-Real-IP $remote_addr;   # overwrites client value; CLIENT_IP_HEADER=x-real-ip may be used
        # Strip client-supplied auth identity. In AUTH_MODE=proxy, have the
        # auth subrequest (auth_request / oauth2-proxy) set Remote-User instead.
        proxy_set_header Remote-User "";
    }
}
```

Use `TRUST_PROXY_HOPS=1` (or `CLIENT_IP_HEADER=x-real-ip`, which nginx overwrites with `$remote_addr`).

### Traefik (Docker labels)

```yaml
services:
  oneapp:
    labels:
      - traefik.enable=true
      - traefik.http.routers.oneapp.rule=Host(`oneapp.example.com`)
      - traefik.http.routers.oneapp.entrypoints=websecure
      - traefik.http.routers.oneapp.tls.certresolver=letsencrypt
      - traefik.http.services.oneapp.loadbalancer.server.port=3000
```

Traefik overwrites `X-Forwarded-For`, `X-Forwarded-Proto` and `X-Forwarded-Host` by default; use `TRUST_PROXY_HOPS=1`. If Traefik
runs behind a Cloudflare Tunnel, set `CLIENT_IP_HEADER=cf-connecting-ip` (Traefik forwards the Cloudflare header) or ensure forwarded
headers are trusted appropriately.

## Architecture at a glance

```
src/
  app/                         layout, home, /t/[slug], /c/[category], /share, /s/[code], /f/[id],
                               /login, /docs/https, /offline, /unavailable, manifest.ts, error/loading/not-found,
                               api/tools/[slug]/[action], api/file-drop/upload, api/auth/{login,logout}, api/health
  proxy.ts                     tool visibility (404), auth redirects/401, disabled-category checks, per-request CSP nonce
  tools/
    _types.ts _server.ts registry.ts registry.server.ts loaders.client.tsx
    <slug>/ meta.ts logic.ts logic.test.ts tool.tsx [worker.ts] [server.ts] messages/en.json
  components/
    shell/                     AppShell, Sidebar, BottomNav, ThemeToggle, SearchOverlay, PwaManager, Logo
    tool/                      ToolShell, ActionBar, ResponsiveDialog, FileDropzone, OutputPanel,
                               Copy/Download/Share/Paste buttons, CodeEditor, MergeEditor, ToolCard, CapabilityNotice
    home/                      HomeServerView, HomeSearch, CategoryView, ServerToolCard, LoginForm, ShareLanding
    ui/                        Button, Input, Textarea, Select, Label/Field, Card, Badge, Switch, Segmented, ResponsiveDialog
  lib/
    client/                    storage/prefs (theme localStorage), hooks (capabilities, hash state, paste prefill), share, share-in, back-dismiss
    server/                    config, auth, guard, headers (client IP), rate-limit, safe-fetch + ip (SSRF), server-storage (SQLite), log, csp
    categories.ts search.ts utils.ts
public/
  sw.js                        service worker (precache shell, runtime cache tools, update prompt handshake)
  pdfjs/                       vendored PDF.js worker (pdf.worker.min.mjs) + Apache-2.0 LICENSE
  wasm/                        self-hosted AVIF codec + ZXing reader with licences
  ocr/                         self-hosted tesseract.js worker/core + fast English model + licences
  qpdf/                        self-hosted qpdf-run worker/glue + qpdf WASM + licences
  heic/                        self-hosted HEIC decoder WASM + MIT licence
  icons/                       generated PWA icons
scripts/                       new-tool, hash-password, check-licenses, check-bundle-budget, generate-icons
tests/
  unit/                        SSRF, auth, rate limit, client IP, DNS handler, server storage, theme storage, config
  e2e/                         smoke (generated per tool), navigation, features, phase2, phase4, share-in, acceptance, offline
```

Design rules enforced by tests:

- `meta.ts` files are data-only; importing tool code, workers or libraries fails `registry.test.ts`.
- Every tool has `logic.ts`, `logic.test.ts`, `messages/en.json`, an entry in `loaders.client.tsx` and a page loader.
- Heavy libraries load only inside the tool chunk or worker; CodeMirror is one shared lazy component; encoders/codecs are inside their
  workers. `check-budget` enforces the shared first-load budget.
- Server tools use only the single API dispatcher; all network helpers in `lib/server/safe-fetch.ts` implement SSRF checks, pinned
  connections, manual redirect re-checking, size/time caps and no credentials.

## Known gaps and next steps

Tracked in `docs/plan.md` and `docs/phase-0.md`:

- **Phase 5 shortlist:** the first 6 daily-use tools are live; the rest of the shortlist is in `docs/plan.md` section 5. All 100 originally planned tools are live; Phase 4 added the final 16 (Wi-Fi QR, barcode generator, HEIC, OCR, PDF protect, currency converter, encrypted pastebin, URL shortener, file drop, voice/screen recorders, webcam/mic test, video/audio editors, ZIP tool, file type/hex).
- **Real-device passes** on physical iPhone (Safari, installed PWA) and Android (Chrome, install, share target, camera/torch, microphone,
  system share sheet, keyboard behaviour). Emulation and Chromium checks pass; the WebKit Playwright profile runs in CI.
- **File share target (images/PDFs):** implemented as a POST multipart share target handled by `public/sw.js` (Cache Storage, latest 5 payloads, cleared on logout), with `/share` offering image converter / Merge PDFs prefilled; Android/Chromium installed-app real-device confirmation is still pending.
- **Storage backup/restore:** SQLite (`DATA_DIR/oneapp.sqlite`) and drop files (`DATA_DIR/file-drops`) are covered by the hourly expiry sweep; an automated backup/restore recipe for the Docker volume is not yet documented beyond copying `/data`.
- **Phone WebKit profile unavailable locally:** `phone-webkit` is configured and runs in CI but could not launch in this arm64 container (missing system libraries); Chromium desktop and phone profiles pass.
- **Per-request nonce CSP** is implemented via `proxy.ts` + `x-nonce` (`'strict-dynamic'`, no `'unsafe-inline'` for scripts); `next.config.ts` no longer emits CSP. Hash-based CSP remains optional hardening.
- **Sub-path hosting** and `BASE_PATH` need a real reverse-proxy verification.
- **Lighthouse mobile target (90+ performance, LCP < 2.5 s, TBT/INP < 200 ms) is not yet met.** A local LHCI run against the
  production build measured the **QR tool page at 0.93 performance / 0.9 s LCP / 330 ms TBT** and the **home page at 0.86 / 2.8 s /
  390 ms**. Shared first-load JS is within budget (178.9 KB home, 182.1 KB tool page, gzip) and the search overlay, PWA manager and
  home tool list were moved to server rendering / lazy chunks to get there; the remaining cost is mostly the Next.js + React client
  runtime. `.lighthouserc.json` therefore runs performance/LCP/TBT assertions as **warnings** in CI (accessibility remains an error)
  so regressions are visible without pretending the budget passes. Run `pnpm dlx @lhci/cli@0.17.0 autorun` after a build.
- **GHCR publishing workflow** (`.github/workflows/release.yml`) pushes multi-arch images on `v*.*.*` tags; CI verifies the image
  builds on pull requests.

## Licences and attribution

OneApp's own code is **MIT** licensed. Production dependencies are mostly permissively licensed, enforced by `pnpm check:licenses`;
documented reviewed exceptions are `caniuse-lite` data (CC-BY-4.0), `argparse` (Python-2.0, permissive transitive dependency of `yaml`),
`sax` 1.6.1 (BlueOak-1.0.0, transitive dependency of `svgo`), `mediabunny` 1.66.7 (MPL-2.0, unmodified dependency for video/audio),
`ua-parser-js` 2.0.11 (AGPL-3.0-or-later, unmodified dependency for the user-agent parser tool), and Next.js's optional
`sharp`/libvips image optimiser (LGPL-3.0-or-later, unused at runtime; `sharp` is also the dev-only icon rasteriser).
`pnpm check:licenses` passes with 332 production packages.

**Third-party licences:** the user-agent parser tool bundles `ua-parser-js` v2 under **AGPL-3.0-or-later**. Distributions or deployments
of the combined application must therefore comply with the AGPL for that dependency; OneApp's source is available at the
[GitHub repository](https://github.com/Mr-Sunglasses/oneapp). No other GPL/AGPL dependency is used.

Phase 4 runtime dependencies: `bwip-js` 4.11.4 (MIT), `@keeratita/heic-converter` 0.6.3 (MIT), `tesseract.js` 7.0.0 (Apache-2.0),
`qpdf-run` 0.2.1 (MIT, bundling qpdf 11.10.0 Apache-2.0), `mediabunny` 1.66.7 (MPL-2.0 reviewed exception), `gifenc` 1.0.3 (MIT) and
`file-type` 22.3.0 (MIT). Vendored codec/asset notices:

- AVIF codec: `@jsquash/avif` / Squoosh / libavif, Apache-2.0 (`public/wasm/AVIF-LICENSE.txt`)
- ZXing reader: `zxing-wasm` via `barcode-detector`, MIT (`public/wasm/ZXING-LICENSE.txt`)
- PDF.js worker: `pdfjs-dist`, Apache-2.0 (`public/pdfjs/LICENSE`)
- OCR: `tesseract.js` + `tesseract.js-core` and `tessdata_fast` English model, Apache-2.0 (`public/ocr/LICENSE-tesseract*.txt`)
- qpdf: `qpdf-run` MIT (`public/qpdf/LICENSE-qpdf-run.txt`) + qpdf 11.10.0 Apache-2.0 (`public/qpdf/LICENSE-qpdf.txt`)
- HEIC decoder: `@keeratita/heic-converter` MIT (`public/heic/LICENSE.txt`)

No code was copied from GPL/AGPL projects. IT-Tools, OmniTools, jam-dev-utilities and the other projects listed in `docs/plan.md` were
references for ideas only.
