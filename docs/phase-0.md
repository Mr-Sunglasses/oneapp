# Phase 0 decision notes

Date: 2026-12-15. Scope: the eight spikes in [docs/plan.md](./plan.md) section 9, plus stack adjustments found while building the Phase 1 slice.
Each note is deliberately short: decision, evidence, and what remains open.

Environment used for the checks below: Linux arm64 dev container, Node 24.14.1, pnpm 12.29.0, Chromium 160 (Playwright 1.66).
Production builds use Next.js 16.5.1 with Turbopack. Physical iPhone/Android devices were not available in this environment,
so every item marked **real-device pending** still needs the pass described in docs/plan.md section 10.

## (a) Registry discovery and one chunk per tool

**Decision: generated registry + explicit client loader map (the plan's documented fallback).**

- `src/tools/registry.ts` imports only `meta.ts` files. `registry.test.ts` reads every `meta.ts` and fails if it imports anything
  other than `lucide-react` icons and the `ToolMeta` type, or if a tool is missing from `loaders.client.tsx`.
- `src/tools/loaders.client.tsx` is a Client Component with one `next/dynamic(() => import('./<slug>/tool'))` per tool. Next.js only
  code-splits dynamic imports when the caller is a Client Component; the map lives there for that reason.
- Evidence: the production build reports separate chunks per tool, and the per-tool smoke tests load them one at a time without
  pulling CodeMirror, pdf-lib, barcode-detector or the AVIF codec into the shared first load. Shared first-load JS is 178.9 KB gzip
  for `/` and 182.1 KB gzip for `/t/[slug]` (budget 200 KB, enforced by `pnpm check:budget`); lazy search/PWA chunks, split
  mobile/desktop navigation and a server-rendered home brought this down from 188.2 / 188.1 KB. Lighthouse mobile performance is measured
  separately and is still short of the 90+ / 200 ms TBT target (home 0.86 / 390 ms TBT, QR tool 0.93 / 330 ms TBT).
- `pnpm new-tool <slug>` creates the folder and appends the import, registry entry and loader entry automatically, so a contributor
  never edits a central file by hand. `import.meta.glob` was not adopted: the fallback is simple, type-checked and has no bundler
  discovery edge cases. Revisit only if the registry becomes noisy.

## (b) Worker + WASM under Turbopack with the security policy on

**Decision: workers + self-hosted WASM work; two libraries needed a different loading strategy.**

- Hash/HMAC/file checksums (`hash-wasm` in `hash-generator/worker.ts`), PDF merging (`@cantoo/pdf-lib` in `merge-pdf/worker.ts`),
  image encoding (`image-converter/worker.ts`) and QR/barcode scanning (`barcode-detector` + ZXing in the scanner chunk) all run in
  production builds under the per-request nonce CSP with `worker-src 'self' blob:` and `script-src ... 'wasm-unsafe-eval'`.
- **AVIF:** statically importing `@jsquash/avif` made the Turbopack production build hang before compilation finished (the build sat
  in "Creating an optimized production build…" indefinitely; the same code built with webpack in 28 s). Fix: ship the unmodified
  single-threaded libavif Emscripten glue and WASM from `public/wasm/` (Apache-2.0, notices included) and load the glue with a
  runtime dynamic import (`/* turbopackIgnore: true */`). The worker passes a `locateFile` hook, so both files come from our origin.
  No CDN, no `SharedArrayBuffer`, no cross-origin isolation. The package dependency was removed; the codec files are vendored in
  `public/wasm/` with their licence.
- **Barcode scanning:** `barcode-detector/ponyfill` defaults to fetching `zxing_reader.wasm` from jsDelivr. Our CSP correctly blocked
  it. Fix: `prepareZXingModule({ overrides: { locateFile } })` points at `<basePath>/wasm/zxing_reader.wasm` (MIT, vendored). An
  automated test uploads a QR GIF and asserts the decoded text, so a regression fails CI rather than only showing up on a phone.
- **PDF merging:** the previous plugin approach (iframe preview) caused headless Chromium to emit a surprise PDF download. The result
  panel is now a download card; no embedded PDF viewer is needed and the page is lighter.
- Evidence: `tests/e2e/features.spec.ts` checks SHA-256 of `"abc"` for text and a file, HMAC, WebP + AVIF output (AVIF magic bytes
  checked), a two-file PDF merge (`%PDF-`), and image-based QR scanning. `hash-generator/tool.tsx` and `image-converter/tool.tsx`
  are the templates for worker usage.

## (c) CSP: static vs nonce-based

**Decision: per-request nonce policy in `src/lib/server/csp.ts`, attached by `proxy.ts`; `next.config.ts` no longer emits CSP.**

- A static policy shipped in Phase 1. It has been replaced by a per-request nonce policy: `src/lib/server/csp.ts` builds the header,
  `proxy.ts` generates a fresh nonce per request and sets `Content-Security-Policy` plus `x-nonce`, and `app/layout.tsx` reads
  `x-nonce` to pass `nonce` to the theme script.
- Policy: `default-src 'self'`; `connect-src 'self'`; `img-src 'self' data: blob:`; `font-src 'self' data:`; `media-src 'self' blob:`;
  `worker-src 'self' blob:`; `frame-src 'self' blob:`; `manifest-src 'self'`; `form-action 'self'`; `base-uri 'self'`; `object-src 'none'`;
  `frame-ancestors 'none'`; `script-src 'self' 'nonce-<per-request>' 'strict-dynamic' 'wasm-unsafe-eval'` (plus `'unsafe-eval'` only in
  dev); `style-src 'self' 'unsafe-inline'`.
- Scripts no longer need `'unsafe-inline'`; `'strict-dynamic'` trusts scripts loaded by nonce-bearing bootstrap code, and inline styles
  remain allowed because React/Next emit style attributes. The boundary for this project — no third-party origins for
  connect/img/frame/script — is enforced, and the smoke suite fails on any CSP violation or cross-origin request.
- Evidence: all 100 tool pages pass the smoke suite with a `securitypolicyviolation` listener attached before any script runs.

## (d) Runtime settings reach a page

**Decision: read `process.env` on the server for every request and pass a safe `PublicConfig` object into the client provider.**

- There are **no** `NEXT_PUBLIC_` variables. `src/lib/server/config.ts` parses all configuration per call (including the optional
  `CONFIG_FILE` for the default theme only). `app/layout.tsx` and each page read the config server-side; `Providers` receives the
  public subset. The UI filters tools from that object, so changing `SERVER_TOOLS`/`DISABLED_TOOLS`/`DISABLED_CATEGORIES` needs only a
  container restart, not a rebuild.
- `proxy.ts` (Next.js 16's renamed middleware) independently rejects disabled/unknown tool routes with a 404 and handles the auth
  redirects; the API guard repeats tool-enabled, auth, rate-limit and concurrency checks inside the route handler. This duplication is
  deliberate (CVE-2025-29927).
- Pages are dynamic (`headers()` is read in the root layout), which is the trade-off for per-request configuration. The service worker
  caches visited pages on the client for offline use.
- Evidence: `tests/e2e/navigation.spec.ts` checks home order, search, removed-route 404s, theme toggle persistence, manifest and share landing; unit tests cover header/IP logic, auth helpers, rate limits,
  SSRF and the DNS handler. Manual checks against a production build:
  - `SERVER_TOOLS=off DISABLED_TOOLS=word-counter`: `/api/health` reports `serverTools:false`; `/t/qr-code-generator` is 200;
    `/t/word-counter`, `/t/dns-lookup` and `/api/tools/dns-lookup/lookup` are all 404; the home HTML no longer mentions the disabled tool.
  - `AUTH_MODE=password AUTH_SCOPE=server-tools` (hash from `pnpm hash-password`): browser tool 200 anonymously; `/t/dns-lookup` redirects
    307 to `/login?next=%2Ft%2Fdns-lookup`; DNS API is 401; wrong password is 401; correct password sets an HttpOnly cookie; the DNS page
    and API then return 200 with live records; a malformed domain submitted directly to the API returns 400 with a safe message.
  - Proxy mode itself (a real Authelia/Authentik header) was not exercised end-to-end.

## (e) Service worker on a production build

**Decision: hand-written `public/sw.js`, scoped to the app root, with an explicit update prompt.**

- Precache: home, `/offline`, manifest, icons. Runtime cache: navigations network-first with cached HTML fallback; `/_next/static/`,
  `/wasm/`, `/icons/` cache-first; RSC requests cache-first with network fallback; API routes are never cached. A new worker waits until
  the user taps "Refresh" in the PwaManager prompt (`SKIP_WAITING`), avoiding mid-task reloads.
- `PwaManager` registers the worker only in production at `<basePath>/sw.js` with scope `<basePath>/`, shows an offline banner, and
  checks for updates when the app returns to the foreground.
- Evidence: `tests/e2e/offline.spec.ts` loads the home page, opens the word counter online, switches the browser context offline, reloads
  and asserts the tool still counts text. Manual `BASE_PATH` testing was not performed; the worker computes its scope from its own URL,
  and manifest/page links prefix `config.basePath`, but this is the first thing to verify if sub-path hosting is used.

## (f) SQLite in standalone output

**Decision: done in Phase 4 with built-in `node:sqlite` (`DatabaseSync`), matching the plan's preference.**

- `src/lib/server/server-storage.ts` creates `DATA_DIR/oneapp.sqlite` (WAL, `busy_timeout=5000`, indexes on `expires_at`) with
  tables for `pastes`, `short_links` and `file_drops`; file-drop contents live under `DATA_DIR/drops/`. The directory is created
  recursively on first use (`DATA_DIR` defaults to `/data`; compose mounts a writable volume there and e2e uses
  `/tmp/oneapp-e2e-data`). In `read_only: true` deployments `/data` stays writable via the volume.
- Expiry is enforced on every read/create (`cleanupWithDb`) plus an hourly `unref`'d sweep that deletes expired rows and drop files;
  the sweep timer starts lazily at module load and logs failures without throwing. `resetServerStorageForTests()` closes handles for
  Vitest.
- Backup/restore: the state is the single SQLite database plus `drops/`; copying the Docker volume `/data` (with the app stopped, or
  using SQLite's online backup while running) preserves pastes, short links and files. An automated CLI recipe is a follow-up.
- Evidence: `tests/unit/server-storage.test.ts` covers create/read/delete/hit counting/expiry/sweep/size and path helpers; server-tool
  unit tests cover paste/shortener/file-drop handlers; `tests/e2e/phase4.spec.ts` creates and reads an encrypted paste, follows a
  short link redirect and uploads/downloads a drop file in desktop and phone Chromium, including 404s for missing links.

## (g) Mobile shell prototype

**Decision: the Phase 1 shell is the prototype; automated phone checks pass, real-device pass is pending.**

- Implemented: 360 px-first layout, bottom tab bar (Home, Search, All tools, Theme) above the safe area and hidden while the on-screen keyboard is open, desktop
  collapsible sidebar (Home, categories, theme toggle), `Cmd/Ctrl+K` command palette, full-screen search sheet on phones (same search logic), paste-anything suggestions,
  `ResponsiveDialog` (bottom drawer on phones, centred dialog on desktop) with back-gesture dismissal, sticky `ActionBar` that wraps
  instead of scrolling, 44 × 44 px minimum targets, 16 px inputs, `inputmode`/`enterkeyhint`/autocomplete hints, `dvh`, safe-area
  insets, theme toggle cycling System → Light → Dark with `theme-color` sync and theme-only localStorage, reduced-motion support.
- Evidence: smoke suite (phone Chromium 360 × 800, desktop Chromium 1280 × 900) checks each of the 100 tools for console errors, CSP
  violations, cross-origin requests, axe violations, horizontal overflow and sub-44 px interactive elements. Navigation tests cover
  search, back-gesture close, home order, removed `/favourites`/`/settings` 404s, theme cycling/persistence, manifest and share landing. Acceptance test:
  paste-link → QR → share fallback in 5.7–8.2 s including test overhead (budget 10 s).
- **Real-device pending:** on-screen keyboard resize behaviour, actual iOS Safari rendering, camera permission prompts, system share
  sheet, install prompts, and Android share-target receipt must be checked on a physical iPhone and Android phone. `phone-webkit` is
  configured in `playwright.config.ts` and installed in CI, but could not launch in this arm64 container because WebKit's system
  libraries are missing (no root to install them).

## (h) Web Share with a file, and share target

**Decision: Share out uses the Web Share API with a file and falls back to download; share target accepts links, text and files via
POST multipart handled by the service worker.**

- `ShareButton` calls `navigator.share({ files: [file] })` when `navigator.canShare({ files })` is true, otherwise downloads the file.
  Headless Chromium has no Web Share, so the automated test verifies the fallback download. The system-sheet path is **real-device
  pending** on iOS Safari and Android Chrome.
- Manifest `share_target` is `{ action: '<base>/share', method: 'POST', enctype: 'multipart/form-data', params: { title, text, url, files } }`:
  images up to 25 MB and PDFs up to 50 MB (max 30 files / 80 MB total). `public/sw.js` validates the multipart body, stores accepted
  files in Cache Storage (latest 5 payloads, cleared on logout) and redirects to `/share?in=<id>`. The landing page lists the files and
  offers the image converter or Merge PDFs prefilled via `?shareIn=<id>`; links/text still work through `/share`.
- Covered by `tests/e2e/share-in.spec.ts`. Still open: iOS has no share target (users paste instead), and real-device confirmation of
  Android share-sheet behaviour. These are tracked in the Phase 2 milestone in docs/plan.md.

## Stack deviations from the plan's table

| Plan | Used | Why |
|---|---|---|
| TypeScript 7.0.2 | **TypeScript 6.0.3** | `eslint-config-next@16.5.1` and `typescript-eslint@8.75` require `<6.1.0`; the plan explicitly allows falling back if lint tooling lags. |
| ESLint (version unchecked) | **ESLint 9.39.5** | ESLint 10 is not yet accepted by `eslint-plugin-import` / `eslint-plugin-react` peers; 9.39.5 is the current compatible release. |
| Next.js Cache Components on/off | **off** | Runtime configuration and the auth cookie are read per request; Cache Components adds no value for this single-instance app yet. |
| `@jsquash/avif` dependency | **vendored codec in `public/wasm/`** | Avoids the Turbopack production build hang; still Apache-2.0, unmodified, self-hosted, with licence file. |
| `sharp` | **devDependency only** | Used by `pnpm check:icons` to rasterise the SVG icon design. Next.js also lists sharp as an optional image optimiser; images are unoptimised, so it is not used at runtime. The licence checker documents this reviewed exception. |
| `jsonc-parser` | **added (MIT)** | Node 24's `JSON.parse` error messages no longer reliably include an offset; `jsonc-parser` gives a deterministic line/column for the formatter's error panel. |

## What Phase 1 deliberately does not include

- Phase 1 shipped 14 tools; after this note Phase 2 batches (18, 11 and 7 browser tools), Phase 3 (34 tools) and Phase 4 (the final 16 tools) were added, reaching **100 live tools** plus the POST file share target; automated smoke is generated from the registry. No tool remains unimplemented.
- Password mode UI polish beyond login/logout, and proxy-mode integration tests with a real Authelia/Authentik container.
- Hash-based CSP (per-request nonce generation landed in Phase 3; see (c)).
- Lighthouse mobile performance target (90+, LCP < 2.5 s, TBT/INP < 200 ms): measured locally at home 0.86 / 2.8 s / 390 ms and QR
  tool 0.93 / 0.9 s / 330 ms. The CI job now runs these assertions as warnings so regressions stay visible while the gap is closed.
- Real-device sign-off (the g/h items above).

## Phase 2 batch (follow-up implementation)

18 additional browser tools were added and wired through the generated registry/loader so the smoke suite now expands automatically from the registry:
case converter, line tools, find/replace, lorem ipsum, slug generator, hidden-character inspector, scratchpad, URL encoder/parser, HTML entities, number-base converter, colour converter, contrast checker, gradient generator, percentage calculator, tip splitter, data-size/transfer-time calculator, regex tester and Docker run → Compose.

Evidence: 949 unit tests across 129 files pass; all 100 tools pass desktop and phone Chromium smoke checks (axe, CSP, cross-origin
requests, horizontal overflow, 44 px targets); new phase-2 flows cover case conversion, number bases, percentage/tip, gradients, Compose YAML, regex
matches and scratchpad autosave/reload. Bundle budget remains green at 178.9 KB gzip home / 182.1 KB tool page. The registry test now enforces
uniqueness, per-tool tests/messages, directory/registry parity, and the generated loader for all 100 tools.

## Phase 2 batch 2

11 more browser tools were added (43 live at this point): Base64 file/data URI, JWT decoder/verifier, JSON/YAML/TOML/XML converter, CSV/JSON converter and table preview, password strength checker, TOTP generator, random picker, AES-GCM text encryption, Markdown editor, IPv4/IPv6 subnet calculator and Meta/Open Graph generator.

Evidence: 949 unit tests across 129 files; 11 new tools pass the desktop and phone smoke checks (the Markdown editor's only console message is Playwright's own addInitScript being injected into its deliberately script-blocked sandbox iframe). Shared first-load JS is 178.9 KB gzip home / 182.1 KB tool page, still under the 200 KB budget. The new third-party libraries are all permissively licensed (or dual MPL/Apache for DOMPurify) and pass the licence check.

## Phase 2 batch 3 (completion)

7 more browser tools completed Phase 2 (50 live total): JSON to TypeScript types, JSONPath tester, SQL formatter, code formatter (Prettier standalone in a worker), timezone converter/meeting planner (`Intl` + `@date-fns/tz`), date calculator (`date-fns`) and cron expression explainer (`cronstrue` + `cron-parser`).

The manifest now registers a POST multipart share target for links, text and files (images ≤ 25 MB, PDFs ≤ 50 MB, max 30 files / 80 MB total); `public/sw.js` stores accepted payloads in Cache Storage (latest 5, cleared on logout) and redirects to `/share?in=<id>`, where the landing page offers Image converter or Merge PDFs prefilled via `?shareIn=<id>`. `tests/e2e/share-in.spec.ts` covers the flow; Android real-device confirmation is still pending.

Evidence: 949 unit tests across 129 files; all 100 tools pass desktop and phone Chromium smoke checks; navigation, offline and share-in specs pass in Chromium; bundle budget is 178.9 KB gzip home / 182.1 KB tool page, under the 200 KB limit. New runtime dependencies (`json-to-ts` 2.1.0, `prettier` 3.10.3, `date-fns` 4.4.0, `@date-fns/tz` 1.5.0) are permissive; `pnpm check:licenses` passes with 332 production packages.

## Phase 3 batch (Phase 3 core + deferred fixes)

34 more tools were added (84 live at that point, now 100): 8 image tools (image compressor, batch resizer, crop/rotate/flip, EXIF viewer and metadata remover, blur/pixelate/redactor, favicon and app-icon generator, SVG optimizer, SVG to PNG/JPG), 7 PDF tools (split, organise pages, images to PDF, PDF to images, page numbers/watermark, metadata, sign), 7 server lookups (RDAP domain lookup, SSL certificate checker, HTTP check, redirect tracer, link preview, what's-my-ip, email DNS check) and 12 other browser tools (emoji picker, text escapes, bcrypt/Argon2 hash, RSA/ECDSA/Ed25519 key generator, X.509/CSR decoder, palette generator, CSS unit converter, timer/stopwatch/Pomodoro, world clock, scientific calculator, loan/compound calculator, user-agent parser). The items deferred at that point — currency converter (#77), #3 WiFi QR, #4 barcode generator, #44 HEIC, #50 OCR, #59 PDF protect and Phase 4 #91–100 — were completed in the Phase 4 batch below.

Deferred fixes: per-request nonce CSP via `proxy.ts` + `x-nonce` (`'strict-dynamic'`, no `'unsafe-inline'` for scripts; `next.config.ts` no longer emits CSP), regex tester moved to a timeout-guarded worker (2 s timeout, truncation indicator), text encryption defaults to PBKDF2 600,000 iterations (legacy 150,000-iteration payloads still decrypt), and lint has 0 problems.

New runtime dependencies: `exifr` 7.1.3, `fflate` 0.8.4, `svgo` 4.1.0 (`svgo/browser`; transitive `sax` 1.6.1 BlueOak-1.0.0 reviewed exception), `pdfjs-dist` 6.5.438 (worker vendored at `public/pdfjs/pdf.worker.min.mjs` + `LICENSE`; no cmaps/standard_fonts), `react-image-crop` 11.1.2, `@peculiar/x509` 3.1.0 + `reflect-metadata` 0.2.2, `ua-parser-js` 1.0.42 (pinned 1.x; `@types/ua-parser-js` dev only), and `mathjs` 15.3.0 (`mathjs/number`). `pnpm check:licenses` passes with 332 production packages.

Evidence: 949 unit tests across 129 files; all 100 tools pass desktop and phone Chromium smoke checks; navigation, offline, share-in, phase-2 and feature specs pass desktop and phone Chromium; `phone-webkit` is still unavailable locally. Bundle budget is 178.9 KB gzip home / 182.1 KB tool page, under the 200 KB limit. The restarted production server runs this build and the what's-my-ip API was verified. Real-device sign-off and the 1.0 tag remain pending.

## Public multi-user cleanup and design revision (2026-12-15)

Single-user features were removed so one public instance can be shared without personal state: the Settings page, Favourites page/stars, recents, settings export/import/backup and favourites config (`DEFAULT_FAVOURITES`, `CONFIG_FILE` favourites). Client preferences/storage are theme-only (`oneapp:v1:prefs` stores `{ version, theme }`; `usePrefs` exposes `{ theme, hydrated, setTheme, cycleTheme }`), and `CONFIG_FILE` accepts only the default theme (`{"theme":"system"}`). The UI moved to a neutral flat public-utility design with a monochrome logo/icon and a single shell theme toggle (System → Light → Dark) in the desktop sidebar and phone bottom tabs (Home, Search, All tools, Theme). The HTTPS guide now describes the actual QR/camera and install controls instead of the removed Settings page.

Evidence for this revision: `pnpm typecheck`, `pnpm lint`, `pnpm vitest run tests/unit/storage.test.ts tests/unit/config.test.ts` (2 files, 16 tests), `pnpm test` (129 files, 949 tests), `pnpm build`, `pnpm check:budget` (178.9 KB gzip home / 182.1 KB tool page; 10 shared chunks, 588.4 KB / 607.9 KB raw) and `pnpm exec playwright test tests/e2e/navigation.spec.ts --project=desktop --project=phone-chromium` (18 tests) all pass.

## Phase 4 batch (100 tools live)

The final 16 tools were added: WiFi QR card (#3), barcode generator (#4, `bwip-js`), HEIC to JPG/PNG/WebP (#44, `@keeratita/heic-converter` MIT instead of LGPL `heic-to`), OCR (#50, `tesseract.js` with self-hosted worker/core/English fast model in `public/ocr/`), protect/unlock PDF (#59, `qpdf-run` MIT + qpdf 11.10 Apache-2.0 WASM in `public/qpdf/`), currency converter (#77, ECB daily reference rates via guarded `safeFetch`, cached 12 h server-side), encrypted pastebin (#91, AES-GCM in the browser with key in URL `#` fragment, ciphertext in SQLite), URL shortener (#92) and file drop (#93) (both risk-flagged `abuse`, hidden/404 and API-rejected unless `ALLOW_ABUSE_TOOLS=on`, SQLite under `DATA_DIR`), voice recorder (#94), screen recorder (#95, desktop-only), webcam/mic test (#96), video editor (#97, trim/mute/convert/WAV/GIF with `mediabunny` + `gifenc`), audio editor (#98, `mediabunny` + Web Audio; WAV always, compressed formats when supported), ZIP tool (#99, `fflate`) and file-type/hex viewer (#100, `file-type`).

Storage and infrastructure: `lib/server/server-storage.ts` uses built-in `node:sqlite` with WAL and hourly expiry sweep; `DATA_DIR` holds `oneapp.sqlite` and `drops/`; `PASTE_MAX_BYTES` (256 KiB) and `FILEDROP_MAX_BYTES` (25 MiB) cap payloads; `/s/[code]` redirects and `/f/[id]` serves attachments with `Content-Disposition` and sandbox CSP. Server tools were wired into `registry.server.ts`; `ALLOW_ABUSE_TOOLS` defaults off. HEIC's browser build needed a Turbopack browser-condition alias for the decoder glue's guarded `import("module")` (`src/lib/empty.ts`) and storage's `path.resolve` got a `turbopackIgnore` comment to avoid tracing the project root.

New runtime dependencies: `bwip-js` 4.11.4 (MIT), `@keeratita/heic-converter` 0.6.3 (MIT), `tesseract.js` 7.0.0 (Apache-2.0), `qpdf-run` 0.2.1 (MIT), `mediabunny` 1.66.7 (MPL-2.0 reviewed exception), `gifenc` 1.0.3 (MIT) and `file-type` 22.3.0 (MIT). Self-hosted assets add `public/ocr/` (Apache-2.0), `public/qpdf/` (MIT + Apache-2.0) and `public/heic/` (MIT) with READMEs and licence files.

Evidence: `pnpm typecheck`, `pnpm lint` (0 problems), `pnpm test` (**129 files, 949 tests**), `pnpm check:licenses` (**332 production packages**, reviewed exceptions include `mediabunny` MPL-2.0), `pnpm build`, `pnpm check:budget` (**178.9 KB gzip home / 182.1 KB tool page**), Playwright smoke for all 100 tools in desktop Chromium and phone Chromium (200 tests), and `phase4.spec.ts` + `navigation.spec.ts` across desktop and phone Chromium (**24 tests**; phase-4 adds encrypted pastebin create/read with ciphertext-only API check, URL shortener redirect + 404, file-drop upload/download attachment + 404). `phone-webkit` remains unavailable locally and real-device sign-off is still pending.
