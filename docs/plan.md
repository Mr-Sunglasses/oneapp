# OneApp: self-hosted essentials toolbox (plan)

Plan version 3, 2026-12-15. Phases 1–4 implemented; milestone statuses updated below.

"OneApp" is a working name taken from this file's name; the real project name is still an open decision (section 12).

**Labels used below.** *Verified* = read from the linked source on 2026-12-15 during research. *Inference* = judgment or platform knowledge that was not re-checked and should be confirmed in Phase 0.

## Implementation status (2026-12-15)

This repository contains all four phases of this plan (**100 of 100 planned tools**, including the final Phase 4 storage, media, OCR and PDF-protect tools) plus the first Phase 5 batch of 6 daily-use tools, so **106 tools are live**. The full technical evidence and deviations are in
[`docs/phase-0.md`](./phase-0.md); the short version:

| Milestone | Status | What exists / what is left |
|---|---|---|
| **Phase 0 — Spikes** | **In progress** (decision notes written; real devices pending) | (a) registry → generated loader map (fallback) with one chunk per tool; (b) workers + self-hosted WASM pass under Turbopack/CSP; (c) CSP chosen — static first, now per-request nonce via `proxy.ts` + `x-nonce`; (d) runtime settings per request; (e) service worker verified offline in Playwright; (f) SQLite done — built-in `node:sqlite` storage under `DATA_DIR` with hourly expiry sweep and per-read cleanup; (g) mobile shell implemented and checked at 360 px + desktop; **real iPhone/Android pass pending**; (h) Web Share with file implemented (download fallback verified headless), link/text share target done, POST file share target implemented via the service worker (**real-device checks pending**). |
| **Phase 1 — Shell + 14 tools** | **Implemented; automated acceptance green; real-device sign-off pending** | Mobile-first shell, shared tool components, paste-anything search, theme toggle (System → Light → Dark), HTTPS notices, all 14 `[1]` tools, Dockerfile/compose, CI workflow, unit + smoke + flow + acceptance tests. Automated acceptance (paste link → QR → share fallback in phone Chromium) measured **5.7–8.2 s** across runs including test overhead, under the 10 s target. |
| **Phase 2 — To about 50 tools** | **Complete — 50/50 tools live; Android real-device confirmation pending** | Phase 2 foundations landed (`pnpm new-tool`, contributor README, bundle budget, installable manifest/icons, offline, share target) plus **18 new browser tools**: case, line, find/replace, lorem, slug, hidden-character inspector, scratchpad, URL, HTML entities, number bases, colour converter, contrast, gradients, percentages, tip split, data size, regex tester and Docker Compose. A second batch added 11 more: Base64 file/data URI, JWT decoder/verifier, JSON/YAML/TOML/XML converter, CSV/JSON converter with table preview, password strength checker (zxcvbn), TOTP generator, random number/dice/coin/list picker, AES-GCM text encryption, Markdown editor with sandboxed preview, IPv4/IPv6 subnet calculator and Meta/Open Graph generator. A third batch added the final 7: JSON→TypeScript types, JSONPath tester, SQL formatter, code formatter, timezone converter/meeting planner, date calculator and cron expression explainer. POST multipart file share target landed (service worker → Cache Storage → `/share?in=<id>`, latest 5 payloads, cleared on logout). Remaining: Android/Chromium real-device confirmation. |
| **Phase 3 — To about 85 tools** | **Done — 34 tools added; deferred items completed in Phase 4; real-device sign-off pending** | Added 34 tools: 8 images, 7 PDF, 7 server lookups and 12 other browser tools. Deferred items later landed in Phase 4: currency converter (#77), WiFi QR (#3), barcode generator (#4), HEIC (#44), OCR (#50) and PDF protect (#59). Nonce CSP, timeout-guarded regex worker and PBKDF2 600k default landed. |
| **Phase 4 — To 100 tools** | **Done — 100/100 tools live** | Added the final 16 tools: WiFi QR card, barcode generator, HEIC converter, OCR, PDF protect, currency converter, encrypted pastebin, URL shortener, file drop, voice recorder, screen recorder, webcam/mic test, video editor, audio editor, ZIP tool and file-type/hex viewer. SQLite (`node:sqlite`) storage + hourly expiry sweep, `/s/[code]`, `/f/[id]`, `/api/file-drop/upload`, self-hosted OCR/qpdf/HEIC assets; URL shortener and file drop are risk-flagged and off by default unless `ALLOW_ABUSE_TOOLS=on`. |
| **Phase 5 — Daily-use tools and later work** | **In progress — batch 1 done (6 tools, 106 live)** | Batch 1 added 6 browser-only tools that need no new dependencies: discount and tax calculator, unit price comparison, group expense splitter, file encryption (`.oaenc`, chunked AES-256-GCM), PDF form filling and image markup. See section 5, “Phase 5 additions”. Still to do: the rest of the Phase 5 shortlist, translations, the lite static image and tool chaining. |

**Verified in this environment:** `pnpm typecheck`, `pnpm lint` (0 problems), **1033 unit tests across 133 files**, `pnpm check:licenses` (**332 production packages**; Phase 4 additions `bwip-js`, `@keeratita/heic-converter`, `tesseract.js`, `qpdf-run`, `mediabunny`, `gifenc`, `file-type` are permissive or reviewed exception `mediabunny` MPL-2.0), `pnpm build` (Turbopack),
`pnpm check:budget` (**158.0 KB gzip home / 160.9 KB gzip tool page**, 170 KB enforced budget), navigation spec (18 tests across desktop and phone Chromium), phase-4 spec (6 tests across desktop and phone Chromium), Playwright smoke generated from the registry for all 100 tools (desktop Chromium and phone Chromium), phase-2/phase-3 flows,
feature flows, navigation, offline, share-in and acceptance tests, the deferred fixes (per-request nonce CSP, timeout-guarded regex worker, PBKDF2 600k default), the production server with the what's-my-ip API verified, Docker image build/run, and a local Lighthouse CI run (median of 3: home 0.98 performance /
0.94 s LCP / 152 ms TBT / 0 CLS; QR tool page 0.99 / 0.78 s / 135 ms / 0 CLS — within the budgets in section 6.7).
**Not verified here:** a physical iPhone/Android device, Playwright WebKit (missing system libraries in this arm64 container;
configured for CI), sub-path reverse proxy deployment, and proxy-header auth against a real reverse proxy. (Password mode and
`SERVER_TOOLS=off`/`DISABLED_TOOLS` were checked manually against a production server: 401/307 redirects, 404s, login and authed DNS
lookup all behaved as intended.)

---

## Changes since version 2

- **Public multi-user cleanup and design revision (2026-12-15):** removed single-user features — the Settings page, Favourites page/stars,
  recents, settings export/import/backup and favourites config (`DEFAULT_FAVOURITES`, config-file favourites). Client preferences/storage are
  theme-only (`{ theme }` under `oneapp:v1:prefs`), and `CONFIG_FILE` only supplies the default theme. The UI moved to a neutral flat
  public-utility design with a monochrome logo/icon and a shell theme toggle cycling System → Light → Dark (desktop sidebar, phone bottom nav);
  phone bottom tabs are Home, Search, All tools, Theme.
- Milestone statuses updated for the Phase 1 implementation (see the tracker above and section 9).
- Phase 0 decision notes recorded in `docs/phase-0.md`.
- Stack adjustments: TypeScript 6.0.3 and ESLint 9.39.5 (lint tooling compatibility; the plan's allowed fallback), Cache Components off,
  `@jsquash/avif` codec vendored in `public/wasm/` to avoid a Turbopack build hang, ZXing reader self-hosted for the CSP, and
  `jsonc-parser` added for precise JSON error locations.
- Phase 1 acceptance test automated in phone Chromium (clipboard paste, QR generation, share fallback) and offline service-worker
  behaviour covered by a Playwright test.
- No change to the 100-tool scope, licence, architecture or Phase 2–5 outcomes.

## Changes since version 1

- **Licence decided: MIT**, with a permissive-only dependency rule (section 11).
- **Mobile-first UI is now a core requirement**, not a nice-to-have. New section 6 defines it; the architecture, tool contract, testing, roadmap and definitions of done are updated to match.
- **Share target and installable app moved earlier** (from "later" to Phase 2), because they are what makes the app feel native on a phone.

---

## 1. Summary

- **What it is.** One self-hosted website with about 100 small everyday tools (QR codes, PDF, images, text, converters, network lookups). Fast, uncluttered, no login by default, one Docker image, MIT-licensed so anyone can host it.
- **Mobile first.** Every tool is designed for a phone at 360 px wide first and scaled up to desktop. It installs to the home screen, works offline for tools already opened, and can receive a link shared from another app.
- **Where the work runs.** 88 of the 100 tools run entirely in the browser, so files and text never leave the device. 12 need the server (DNS, domain, certificate lookups, pastebin and similar).
- **Why build rather than adopt.** No existing project covers everyday, developer, PDF, image and network tools in one app, and none at this breadth uses Next.js + shadcn/ui. Getting the same coverage today takes about five containers.
- **The cost.** Months of part-time work, an image about 8x larger than static competitors, and a server that needs regular security patches.
- **Stopgap.** Deploy OmniTools or the `sharevb/it-tools` fork today so the build is not blocking daily use.

---

## 2. Goal and scope

**Goal.** A daily-driver toolbox that is as comfortable on a phone as on a laptop, shipped as one container.

**Audience.** First the owner on their own server; second, self-hosters who run it with `docker compose up`.

**Assumptions.**
- TypeScript in strict mode, a single Next.js app, no monorepo.
- English only at launch; strings structured for translation from day one.
- Single container, single instance; no Kubernetes or multi-replica support.
- Public repo on GitHub, images on GHCR.

**Out of scope.**
- User accounts, OIDC, teams (a reverse proxy does this better).
- Office document conversion (needs LibreOffice).
- AI tools that need API keys.
- Native mobile apps. The installable web app is the mobile app.
- The excluded tools listed at the end of section 5.

---

## 3. Prior art (verified 2026-12-15)

| Project | Stack / licence | State | Where it falls short |
|---|---|---|---|
| [IT-Tools](https://github.com/CorentinTh/it-tools) | Vue 3, Vite; GPL-3.0 | Stalled: recent commits are chores; 877 open issues and PRs | Developer-only; no PDF, image or server lookups |
| [sharevb/it-tools](https://github.com/sharevb/it-tools) | Same; GPL-3.0 | Active | Machine-generated translations; still Vue |
| [OmniTools](https://github.com/iib0011/omni-tools) | React, MUI, Vite; MIT | Active; 28 MB image | No server tools; privacy incident ([#301](https://github.com/iib0011/omni-tools/issues/301)): PDF editor sent analytics to a third party |
| [CyberChef](https://github.com/gchq/CyberChef) | Plain JS; Apache-2.0 | Active | Recipe UI built for analysts (inference) |
| [Stirling-PDF](https://github.com/Stirling-Tools/Stirling-PDF) | Java + TS; open-core | Active | PDF only; proprietary directories; free for up to 5 users |
| [BentoPDF](https://github.com/alam00000/bentopdf) | Client-side JS; AGPL-3.0 or paid | Active | PDF only |
| [VERT](https://github.com/VERT-sh/VERT) | Svelte + WASM; AGPL-3.0 | Active | Conversion only |
| [ConvertX](https://github.com/C4illin/ConvertX) | TS, server-side; AGPL-3.0 | Active | Conversion only; all processing on the server |
| [jam-dev-utilities](https://github.com/jamdotdev/jam-dev-utilities) | Next.js + shadcn + cmdk; GPL-3.0 | 33 tools | Closest stack match, but developer-only |
| [delphitools](https://github.com/1612elphi/delphitools) | Ember; 0BSD | About 92 tools | No server tools; different stack |
| [Web-Check](https://github.com/Lissy93/web-check) | TS; MIT | Active | Website lookups only; good reference for server tools |

**What users of those projects ask for (from their issue trackers).**
- Sub-path hosting (IT-Tools #823; OmniTools #198, #388).
- Favourites that survive in Docker (IT-Tools #602) — not planned for OneApp, which is a public multi-user utility with no per-user library.
- DNS, SSL and webpage tools (IT-Tools #831). Static apps cannot do these.
- SSH key generation, certificate decoder, IPv6 calculator, HEIC to JPEG, PDF signing, authentication.

**How this project differs.**
1. **Enforced privacy.** A browser policy blocks any tool from calling a third party, and a test fails the build if one tries.
2. **Breadth in one app.** Everyday, developer, PDF, image and network tools together.
3. **Mobile first.** Designed for the phone, installable, share-sheet integration (section 6).
4. **Server lookups done safely.** One hardened fetch path with SSRF protection and rate limits.
5. **"Paste anything" search.** Paste a link and it offers the QR generator, URL parser and redirect tracer; paste a JWT and it offers the decoder.
6. **Honest capability notices.** A tool that needs HTTPS or a camera says so instead of failing silently.

---

## 4. Stack (versions verified 2026-12-15)

| Item | Version | Notes |
|---|---|---|
| Next.js | 16.5.1 (16.x is Active LTS) | App Router, Turbopack default, `output: 'standalone'` |
| React | 19.3.1 | |
| Tailwind CSS | 4.3.5 | |
| shadcn CLI | 4.24.1 | Base UI is the default component base since July 2026 |
| TypeScript | 7.0.2 | Fall back to 5.x/6.x if lint tooling lags — **fallback taken: 6.0.3** |
| Node.js | 26 LTS in the image | 22 and 24 still supported for local development |
| pnpm | 12.x | |
| Vitest / Playwright | 5.1.2 / 1.66.0 | |

**Setup changes to know about.**
- **Next.js 16:** `middleware.ts` is now `proxy.ts`; `params`, `cookies()` and `headers()` must be awaited; `next lint` is removed ([release post](https://nextjs.org/blog/next-16)).
- **Cache Components** are on for new apps since 16.4 and become the default in Next.js 17. Decide in Phase 0 whether to start with them on. **Decision: off** for the single-instance runtime-configured app.
- **shadcn/ui:** the `cn` helper is its own package since September 2026; start with `pnpm dlx shadcn@latest init -t next` ([changelog](https://ui.shadcn.com/docs/changelog)).
- **Telemetry:** set `NEXT_TELEMETRY_DISABLED=1` and keep the `create-next-app` agent-feedback option off.

**Implementation adjustments (from Phase 0):**
- TypeScript **6.0.3** and ESLint **9.39.5** are used because `eslint-config-next@16.5.1` / `typescript-eslint@8.75` do not accept TypeScript 7 or ESLint 10 yet.
- `@jsquash/avif` is not a package dependency; its unmodified single-threaded codec JS + WASM (Apache-2.0) is vendored in `public/wasm/` and loaded at runtime. This avoids a Turbopack production build hang and keeps every byte self-hosted.
- `barcode-detector`'s ZXing reader WASM is self-hosted in `public/wasm/zxing_reader.wasm` via `prepareZXingModule`, because the library's default jsDelivr fetch is blocked by our CSP.
- `jsonc-parser` (MIT) supplies JSON error offsets. `sharp` is a devDependency for icon generation only.
- Phase 2 completion added `json-to-ts` 2.1.0 (ISC), `prettier` 3.10.3 (MIT), `date-fns` 4.4.0 (MIT) and `@date-fns/tz` 1.5.0 (MIT), all permissive.
- Phase 3 added `exifr` 7.1.3, `fflate` 0.8.4, `svgo` 4.1.0 (`svgo/browser`; transitive `sax` 1.6.1 BlueOak-1.0.0 reviewed exception), `pdfjs-dist` 6.5.438 (worker vendored at `public/pdfjs/pdf.worker.min.mjs` + `LICENSE`; no cmaps/standard_fonts), `react-image-crop` 11.1.2, `@peculiar/x509` 3.1.0 + `reflect-metadata` 0.2.2, `ua-parser-js` 1.0.42 (pinned 1.x; `@types/ua-parser-js` dev only) and `mathjs` 15.3.0 (`mathjs/number`).
- Phase 4 added `bwip-js` 4.11.4 (MIT, barcodes), `@keeratita/heic-converter` 0.6.3 (MIT, decoder WASM self-hosted at `public/heic/`), `tesseract.js` 7.0.0 (Apache-2.0, worker/core/model self-hosted at `public/ocr/`), `qpdf-run` 0.2.1 (MIT, worker/glue/qpdf 11.10 WASM self-hosted at `public/qpdf/`), `mediabunny` 1.66.7 (MPL-2.0 reviewed exception, video/audio editing), `gifenc` 1.0.3 (MIT, GIF encoding) and `file-type` 22.3.0 (MIT, magic-byte detection); `pnpm check:licenses` passes with 332 production packages.

---

## 5. The 100 tools

Run: **C** = browser only, **S** = needs server, **S+DB** = server with storage. **[1]** = first slice (14 tools). **Status:** ✅ live in this build, ⏳ planned.

### QR and barcodes (4)

| # | Tool | Run | Library / notes | Status |
|---|---|---|---|---|
| 1 | QR code generator (link, text, contact; SVG/PNG) **[1]** | C | `qr` 0.7.2; `qr-code-styling` if logos are wanted | ✅ |
| 2 | QR and barcode scanner (camera, image, paste) **[1]** | C | `barcode-detector` 3.2.6 (zxing-wasm); camera needs HTTPS | ✅ |
| 3 | WiFi QR card (printable) | C | `qr`; printable card, password shown only on the card if requested | ✅ |
| 4 | Barcode generator (EAN, Code128, DataMatrix) | C | `bwip-js` 4.11.4 (MIT); PNG or SVG | ✅ |

### Text (11)

| # | Tool | Run | Library / notes | Status |
|---|---|---|---|---|
| 5 | Word and character counter **[1]** | C | `Intl.Segmenter` | ✅ |
| 6 | Case converter | C | none | ✅ |
| 7 | Text diff **[1]** | C | `diff` + CodeMirror merge view; unified view on phones | ✅ |
| 8 | Line tools (sort, dedupe, reverse, trim) | C | none | ✅ |
| 9 | Find and replace (regex) | C | none | ✅ |
| 10 | Lorem ipsum generator | C | none | ✅ |
| 11 | Markdown editor and preview | C | `marked` + DOMPurify, preview in a sandboxed iframe | ✅ |
| 12 | Slug generator | C | none | ✅ |
| 13 | Hidden-character and Unicode inspector | C | none | ✅ |
| 14 | Emoji and symbol picker | C | bundled emoji data set | ✅ |
| 15 | Scratchpad (local autosave) | C | localStorage | ✅ |

### Data formats (7)

| # | Tool | Run | Library / notes | Status |
|---|---|---|---|---|
| 16 | JSON formatter and validator **[1]** | C | CodeMirror | ✅ |
| 17 | JSON / YAML / TOML / XML converter | C | `yaml`, `smol-toml`, `fast-xml-parser` | ✅ |
| 18 | CSV / JSON converter and table viewer | C | `papaparse` | ✅ |
| 19 | JSON to TypeScript types | C | `json-to-ts` | ✅ |
| 20 | JSONPath tester | C | `jsonpath-plus` (`eval: 'safe'`) | ✅ |
| 21 | SQL formatter | C | `sql-formatter` | ✅ |
| 22 | Code formatter (HTML, CSS, JS, Markdown) | C | `prettier` standalone, in a worker | ✅ |

### Encode and decode (7)

| # | Tool | Run | Library / notes | Status |
|---|---|---|---|---|
| 23 | Base64 text **[1]** | C | none | ✅ |
| 24 | Base64 file / data URI | C | none | ✅ |
| 25 | URL encode/decode and parser | C | `URL` API | ✅ |
| 26 | HTML entities | C | none | ✅ |
| 27 | JWT decoder and verifier | C | Web Crypto (own decoder/HMAC verifier); sensitive | ✅ |
| 28 | Number base converter | C | BigInt | ✅ |
| 29 | Text / binary / hex / punycode / escapes | C | none | ✅ |

### Security and generators (10)

| # | Tool | Run | Library / notes | Status |
|---|---|---|---|---|
| 30 | Password and passphrase generator **[1]** | C | `crypto.getRandomValues` | ✅ |
| 31 | Password strength checker | C | `@zxcvbn-ts/core`, lazy dictionaries | ✅ |
| 32 | UUID / ULID / NanoID generator **[1]** | C | none | ✅ |
| 33 | Hash, HMAC and file checksum **[1]** | C | `hash-wasm`, streamed in a worker | ✅ |
| 34 | Bcrypt / Argon2 hash and verify | C | `hash-wasm`, in a worker | ✅ |
| 35 | TOTP / 2FA code generator | C | `otpauth`; sensitive | ✅ |
| 36 | Text encrypt / decrypt (AES-GCM) | C | Web Crypto; PBKDF2-SHA-256 default 600,000 iterations (legacy 150k payloads decrypt); needs HTTPS | ✅ |
| 37 | RSA / ECDSA / Ed25519 / SSH key generator | C | Web Crypto; RSA/ECDSA/Ed25519 + OpenSSH public key; needs HTTPS | ✅ |
| 38 | X.509 certificate and CSR decoder | C | `@peculiar/x509` + `reflect-metadata` | ✅ |
| 39 | Random number, dice, coin, list picker | C | none | ✅ |

### Images (11)

| # | Tool | Run | Library / notes | Status |
|---|---|---|---|---|
| 40 | Image converter (PNG, JPEG, WebP, AVIF) **[1]** | C | Canvas + vendored `@jsquash/avif` codec, in a worker | ✅ |
| 41 | Image compressor | C | Canvas | ✅ |
| 42 | Batch resizer | C | Canvas + `fflate` | ✅ |
| 43 | Crop, rotate, flip | C | `react-image-crop` | ✅ |
| 44 | HEIC to JPG/PNG | C | `@keeratita/heic-converter` 0.6.3, MIT, CSP-safe with self-hosted `heic-decoder.wasm` in `public/heic/` (replaces LGPL `heic-to`); JPG/PNG/WebP | ✅ |
| 45 | EXIF viewer and metadata remover | C | `exifr` | ✅ |
| 46 | Blur / pixelate / redact | C | Canvas | ✅ |
| 47 | Favicon and app-icon generator | C | Canvas + `fflate` | ✅ |
| 48 | SVG optimiser | C | `svgo/browser` | ✅ |
| 49 | SVG to PNG/JPG | C | Canvas | ✅ |
| 50 | OCR (image to text) | C | `tesseract.js` 7.0.0 self-hosted worker/core + English fast model in `public/ocr/` | ✅ |

### PDF (9)

| # | Tool | Run | Library / notes | Status |
|---|---|---|---|---|
| 51 | Merge PDFs **[1]** | C | `@cantoo/pdf-lib` (maintained MIT fork) | ✅ |
| 52 | Split / extract pages | C | same | ✅ |
| 53 | Organise pages (reorder, rotate, delete) | C | `@cantoo/pdf-lib` (no `pdfjs-dist` thumbnails) | ✅ |
| 54 | Images to PDF | C | `@cantoo/pdf-lib` | ✅ |
| 55 | PDF to images | C | `pdfjs-dist` (vendored worker at `public/pdfjs/pdf.worker.min.mjs`) | ✅ |
| 56 | Page numbers and watermark | C | `@cantoo/pdf-lib` | ✅ |
| 57 | Metadata viewer and stripper | C | same | ✅ |
| 58 | Sign PDF (draw and place) | C | same; finger drawing on phones | ✅ |
| 59 | Protect / unlock PDF | C | `qpdf-run` 0.2.1 MIT WASM self-hosted in `public/qpdf/` (qpdf 11.10, Apache-2.0) | ✅ |

### Colour and CSS (5)

| # | Tool | Run | Library / notes | Status |
|---|---|---|---|---|
| 60 | Colour converter and picker | C | self-contained | ✅ |
| 61 | Contrast checker (WCAG) | C | self-contained | ✅ |
| 62 | Palette and shade generator | C | self-contained | ✅ |
| 63 | Gradient generator | C | none | ✅ |
| 64 | CSS unit converter (px, rem, em) | C | none | ✅ |

### Date and time (6)

| # | Tool | Run | Library / notes | Status |
|---|---|---|---|---|
| 65 | Unix timestamp converter **[1]** | C | `Intl` | ✅ |
| 66 | Time-zone converter / meeting planner | C | `Intl` + `@date-fns/tz` | ✅ |
| 67 | Date calculator (difference, add, age) | C | `date-fns` | ✅ |
| 68 | Timer, stopwatch, pomodoro | C | none | ✅ |
| 69 | World clock | C | `Intl` | ✅ |
| 70 | Cron expression explainer | C | `cronstrue` + `cron-parser` | ✅ |

### Maths, units, money (7)

| # | Tool | Run | Library / notes | Status |
|---|---|---|---|---|
| 71 | Unit converter **[1]** | C | own tables | ✅ |
| 72 | Percentage, discount and tax calculator | C | none | ✅ |
| 73 | Scientific calculator | C | `mathjs/number`, lazy | ✅ |
| 74 | Tip and bill splitter | C | none | ✅ |
| 75 | Loan and compound-interest calculator | C | none | ✅ |
| 76 | Data size and transfer-time calculator | C | none | ✅ |
| 77 | Currency converter | S | ECB daily reference rates via guarded `safeFetch` (30 currencies), cached 12 h server-side | ✅ |

### Web and network, browser side (5)

| # | Tool | Run | Library / notes | Status |
|---|---|---|---|---|
| 78 | Regex tester | C | timeout-guarded worker (2 s, truncation indicator) | ✅ |
| 79 | IPv4 / IPv6 subnet calculator | C | `ipaddr.js` | ✅ |
| 80 | User-agent parser and device info | C | `ua-parser-js` 1.0.42 (pinned 1.x; **2.x is AGPL**) | ✅ |
| 81 | Meta / Open Graph tag generator | C | none | ✅ |
| 82 | Docker run to Compose converter | C | none (own parser; no `composerize` dependency) | ✅ |

### Network lookups, server side (8)

| # | Tool | Run | Library / notes | Status |
|---|---|---|---|---|
| 83 | DNS lookup **[1]** | S | `node:dns` Resolver | ✅ |
| 84 | Domain lookup (RDAP) | S | RDAP only via `safeFetch` | ✅ |
| 85 | SSL certificate checker | S | `node:tls` | ✅ |
| 86 | HTTP headers and up/down check | S | hardened fetch | ✅ |
| 87 | Redirect tracer / URL expander | S | hardened fetch, manual redirects | ✅ |
| 88 | Link preview inspector | S | hardened fetch + HTML parser | ✅ |
| 89 | What's my IP | S | no outbound call | ✅ |
| 90 | Email DNS check (MX, SPF, DKIM, DMARC) | S | `node:dns` | ✅ |

### Sharing, server with storage (3)

| # | Tool | Run | Library / notes | Status |
|---|---|---|---|---|
| 91 | Encrypted pastebin (expiring, key stays in the URL hash) | S+DB | AES-GCM client-side, key in URL `#` fragment, ciphertext in SQLite under `DATA_DIR` | ✅ |
| 92 | URL shortener | S+DB | **abuse risk; off by default** (`ALLOW_ABUSE_TOOLS=on`), SQLite `/s/<code>` | ✅ |
| 93 | File drop (expiring, size-capped) | S+DB | **abuse risk; off by default** (`ALLOW_ABUSE_TOOLS=on`), SQLite metadata + file under `DATA_DIR/drops`, `/f/<uuid>` | ✅ |

### Media, device, files (7)

| # | Tool | Run | Library / notes | Status |
|---|---|---|---|---|
| 94 | Voice recorder | C | MediaRecorder | ✅ |
| 95 | Screen recorder | C | `getDisplayMedia`; desktop only, hidden on phones | ✅ |
| 96 | Webcam and microphone test | C | needs HTTPS | ✅ |
| 97 | Video trim / mute / extract audio / to GIF | C | trim/mute/convert MP4/WebM/WAV/GIF via `mediabunny` + `gifenc` | ✅ |
| 98 | Audio converter and trimmer | C | `mediabunny` + Web Audio; WAV export, compressed formats when supported | ✅ |
| 99 | ZIP create / extract | C | `fflate` | ✅ |
| 100 | File type identifier and hex viewer | C | `file-type` + first 64 KB hex/ASCII dump | ✅ |

### Phase 5 additions (daily use)

Chosen for everyday, non-developer value. All run in the browser and reuse existing dependencies.

| # | Tool | Run | Library / notes | Status |
|---|---|---|---|---|
| 101 | Discount and tax calculator | C | stacked discounts, add/remove tax, CGST/SGST half split, original price | ✅ |
| 102 | Unit price comparison | C | per 100 g / kg / L / fl oz / item, multipacks | ✅ |
| 103 | Group expense splitter | C | integer cents, partial splits, greedy settle-up (≤ n − 1 payments), local autosave | ✅ |
| 104 | Encrypt and decrypt files | C | Web Crypto AES-256-GCM, 1 MiB chunks, counter IVs, header + final-flag AAD; format documented in `logic.ts` | ✅ |
| 105 | Fill PDF forms | C | `@cantoo/pdf-lib` AcroForm in a worker; writes only changed fields; flatten; WinAnsi check | ✅ |
| 106 | Image markup | C | canvas; vector shapes redrawn at full size, capped at 16.7 MP for iOS | ✅ |

**Phase 5 shortlist, not built yet:** hours/duration calculator, number to words (lakh/crore and international), PDF to text (`pdfjs-dist`
plus OCR fallback), text to speech (local voices only), flashlight/magnifier, compass and spirit level, sound level meter, metronome/tone
generator, screen and keyboard testers, passport photo sheet, image collage, image watermark, local device-to-device transfer over WebRTC
(needs a new signalling endpoint and its own design pass), and developer reference tools (HTTP status, MIME, chmod, JSON diff,
Markdown table, cURL converter).

### Left out, or off by default

- **Media downloaders (YouTube and similar): excluded.** Legal risk, and they break constantly.
- **URL shortener and file drop: off unless the owner opts in**, and creation requires the instance password. One abusive link can get a whole public domain flagged.
- **Port scanner, open CORS proxy, email sender, temporary email: excluded.** Each turns the server into an attack or spam relay.
- **Background remover: excluded for now.** The main library is AGPL.
- **Speech-to-text and IP geolocation: excluded.** Both depend on third-party services.
- **PDF compression: excluded.** No good permissively licensed browser option was found.

---

## 6. Mobile-first UI (new)

**Principle.** The phone layout is the default design; desktop is the enhancement. Every tool must be fully usable one-handed at 360 px wide, with no feature that exists only on desktop unless the browser itself cannot do it (screen recording).

Items in this section are design decisions plus platform knowledge (inference); the platform claims are confirmed on real devices in Phase 0.

### 6.1 Layout and navigation

- **Breakpoints.** Design at 360 px first, then 768 px (tablet) and 1024 px+ (desktop).
- **Phone navigation.** A bottom tab bar with four items: Home, Search, All tools, Theme (cycles System → Light → Dark). It sits above the home-indicator safe area and hides when the on-screen keyboard is open.
- **Desktop navigation.** A collapsible sidebar with Home, categories and the theme toggle, plus a `Cmd/Ctrl+K` command palette.
- **Search.** On phones, search opens as a full-screen sheet with a large input and big result rows. On desktop it is the command palette. Both use the same search logic, including "paste anything".
- **Home screen.** Search box first, then categories, then the full All tools list.
- **Back behaviour.** Sheets and drawers close on the system back gesture instead of leaving the tool.

*Implementation:* all of 6.1 is in `AppShell`, `Sidebar`, `BottomNav`, `ThemeToggle`, `SearchOverlay`, `HomeServerView` and `useBackDismiss`; covered by navigation and acceptance tests.

### 6.2 Tool page layout

- **Phone.** Single column in a fixed order: input, options, output. Options that are rarely changed collapse into a bottom drawer.
- **Desktop.** Two panes: input and options on the left, output on the right.
- **Sticky action bar.** On phones the primary actions (Copy, Download, Share) stay pinned at the bottom within thumb reach.
- **Shared components do the work.** `ToolShell`, `ActionBar`, `ResponsiveDialog` (dialog on desktop, bottom drawer on phones), `FileDropzone` and `OutputPanel` implement these rules once, so individual tools get mobile behaviour for free.
- **Wide content.** Tables, diffs and code scroll horizontally inside their own container; the page itself never scrolls sideways. Diff uses a unified view on phones and side-by-side on desktop.

*Implementation:* `ToolShell` takes children in input/options → output order and an `actions` slot rendered in the sticky `ActionBar`. `ActionBar` wraps onto a second line instead of scrolling horizontally, so no action is hidden off-screen. `ResponsiveDialog` is implemented and used by search; tools with many options currently use inline panels rather than a rare-options drawer (acceptable at the current option counts; revisit when a tool has more options).

### 6.3 Touch and input

- **Touch targets** are at least 44 x 44 px with 8 px between them.
- **No hover-only UI.** Anything shown in a tooltip also has a visible label or a tap target.
- **Text inputs are at least 16 px** so iOS does not zoom the page on focus.
- **The right keyboard for each field:** `inputmode` (numeric, decimal, url, email), `enterkeyhint`, and `autocapitalize`, `autocorrect` and `spellcheck` turned off for code, hashes and passwords.
- **Paste button** on every input, because long-press paste is slow. Clipboard reads need HTTPS and a tap.
- **Sliders and steppers** instead of tiny number fields where a value has a range.
- **Code editor.** CodeMirror 6, chosen partly because it supports touch; line wrapping on by default on phones.

*Implementation:* inputs use `text-base`; QR, JSON, Base64, hash, timestamp, unit, DNS inputs have paste buttons; code/hash/password fields disable autocorrect/autocapitalize/spellcheck; ranges are used for lengths/quality/quiet zone. The smoke suite fails any visible interactive element smaller than 44 × 44 px.

### 6.4 Viewport, keyboard and safe areas

- **Viewport meta** uses `viewport-fit=cover`, and layout respects `env(safe-area-inset-*)` for notches and the home indicator.
- **Dynamic viewport units** (`dvh`, not `vh`) so content is not hidden behind the browser toolbar.
- **On-screen keyboard.** The focused field scrolls into view and the action bar is not left floating over the input.
- **Orientation.** Portrait and landscape both work; nothing is locked.
- **Theme.** Dark and light follow the system setting, with a manual override; the browser toolbar colour matches via `theme-color`.
- **Reduced motion** is respected.

*Implementation:* viewport export uses `viewportFit: 'cover'`; bottom nav/ActionBar/dialogs use `env(safe-area-inset-bottom)`; `useKeyboardOpen` hides the bottom nav using `visualViewport`; the theme is applied before hydration by an inline script and kept in sync with `theme-color` and `prefers-color-scheme`; reduced-motion media query is in `globals.css`. Real-device keyboard overlay behaviour remains to be confirmed (Phase 0(g)).

### 6.5 Files, camera and sharing

- **File picking** uses the native picker with the right `accept` types, so phones offer Photos, Files and Camera. Drag and drop is a desktop extra.
- **Camera capture** is offered directly for image tools and the QR scanner (rear camera by default, torch toggle where the browser supports it).
- **Share out.** Results go to the system share sheet through the Web Share API, including files, so a QR image can be sent straight to WhatsApp or saved to Photos. Download is the fallback.
- **Share in.** As an installed app, OneApp registers as a share target: share a link from any app and it opens the QR generator; share an image and it offers the image tools. This is Android/Chromium only; iOS does not support it (inference, confirm in Phase 0).
- **Large files on phones.** Phones run out of memory sooner, and iOS limits canvas size. Image and PDF tools show a size warning, process in a worker, and downscale or refuse beyond a per-tool cap instead of crashing the tab.

*Implementation:* `FileDropzone` + camera capture label in the image converter; QR scanner has rear-camera start, torch toggle and image upload/paste. `ShareButton` uses `navigator.share({ files })` when available and downloads otherwise. Size caps/warnings: images refuse > 25 MB and warn > 12 MB; PDFs refuse > 50 MB per file / 80 MB total, max 30 files, warn > 20 MB. **Share-in files (images/PDFs) are implemented** — the manifest registers a POST multipart share target; `public/sw.js` validates the payload, stores it in Cache Storage and redirects to `/share?in=<id>`, where `ShareLanding` lists the files and offers the image converter or Merge PDFs prefilled via `?shareIn=<id>`. Share-in caches keep the latest 5 payloads and are cleared on logout; Android/Chromium installed-app real-device confirmation is still pending.

### 6.6 Installable and offline

- **Installable** to the home screen on Android and iOS, with proper icons, splash colours and standalone display.
- **Offline.** The shell and home page are precached; each tool is cached on first visit; server tools show "needs connection".
- **Update flow.** A small "new version available" prompt instead of a silent reload mid-task.
- **Storage caveat.** Safari can clear local storage for sites that are not installed and not visited for a while (inference). Only the theme preference is kept in localStorage (no user library, export/import or backup), and installing to the home screen is recommended in the docs.

*Implementation:* `app/manifest.ts`, generated 192/512/maskable/apple icons, `public/sw.js`, `PwaManager`, theme toggle with versioned localStorage, install guidance in `/docs/https`. Offline for a visited tool is covered by `tests/e2e/offline.spec.ts`.

### 6.7 Performance budget for phones

- **Target device:** a mid-range Android phone on a 4G connection.
- **Shared first-load JavaScript:** at most 200 KB gzipped, enforced in CI.
- **Lighthouse mobile:** performance 90+ on the home page and a simple tool page; LCP under 2.5 s; INP under 200 ms.
- **Heavy work runs in web workers** so the UI never freezes while hashing, converting or merging.
- **Heavy libraries load only inside the tool that needs them.**

*Implementation:* `pnpm check:budget` reads `.next/diagnostics/route-bundle-stats.json`; measured **158.0 KB gzip (`/`), 160.9 KB gzip (`/t/[slug]`)** and the enforced limit is now **170 KB gzip**. The search overlay and PWA manager are lazy, the desktop sidebar only mounts on desktop viewports, the home page is server-rendered with plain delegated-navigation links instead of a hydrated link per tool, offscreen tool groups use `content-visibility: auto`, and the tool registry (metadata and icons) loads with the lazy search overlay rather than the shared shell bundle. CI includes a Lighthouse mobile job (`@lhci/cli` + `.lighthouserc.json`). **Lighthouse target status: met.** A local median of 3 runs measured home **0.98 performance, 0.94 s LCP, 152 ms TBT, 0 CLS** and QR tool page **0.99 / 0.78 s / 135 ms / 0 CLS**; performance is enforced as an error in CI; LCP and TBT run as advisory warnings (median of 3 runs). Hashing, image encoding/compression, PDF work, code formatting, bcrypt/Argon2 and timeout-guarded regex testing run in workers; superseding a request cancels the in-flight worker (via a shared `useWorkerJob` hook) and HEIC conversions abort and free their decoder. CodeMirror, pdf-lib, barcode-detector, AVIF, hash-wasm, Prettier, pdfjs-dist, exifr, svgo and mathjs are not in the shared first-load chunks.

### 6.8 Known browser differences on mobile (inference, confirm in Phase 0)

| Area | Difference | Handling |
|---|---|---|
| Barcode scanning | iOS has no native `BarcodeDetector` | WASM polyfill, already planned — implemented with self-hosted ZXing reader |
| Share target | Not available on iOS | Feature-detect; iOS users paste instead |
| Audio/video recording | Safari records MP4/AAC, Chrome records WebM | Detect supported type; label the output format |
| Downloads in an installed iOS app | Blob downloads behave inconsistently | Prefer the share sheet on iOS |
| Screen recording | Not available on phones | Tool hidden via capability flag |
| Plain HTTP on a home network | Camera, clipboard read, offline and Web Crypto are disabled | Detect, show a notice, document HTTPS setup |

---

## 7. Architecture

### 7.1 Project structure

```
src/
  app/
    page.tsx                       home: search, categories, all tools
    t/[slug]/page.tsx              one tool page; runtime configuration + auth gate
    c/[category]/page.tsx
    share/page.tsx                 share-target landing (link/text + POST files)
    login/page.tsx  docs/https/  offline/  unavailable/
    manifest.ts  icon.svg  error.tsx  loading.tsx  not-found.tsx  globals.css
    api/tools/[slug]/[action]/route.ts   single entry for all server tools
    api/file-drop/upload/route.ts        multipart upload for the file drop tool
    s/[code]/route.ts  f/[id]/route.ts   short-link redirect and expiring file download
    api/auth/login/route.ts  api/auth/logout/route.ts  api/health/route.ts
  tools/
    _types.ts  _server.ts  registry.ts  registry.server.ts  loaders.client.tsx
    qr-code-generator/
      meta.ts        data only, no heavy imports
      tool.tsx       'use client'; default export; its own chunk
      logic.ts       pure functions
      logic.test.ts
      worker.ts      optional
      server.ts      optional: schema + handler
      messages/en.json
    ... (100 tools live: Phase 1 + Phase 2 + Phase 3 + Phase 4)
  components/ui/      shadcn-style primitives on Base UI
  components/shell/   AppShell, BottomNav, Sidebar, ThemeToggle, SearchOverlay, PwaManager, Logo
  components/tool/    ToolShell, ActionBar, ResponsiveDialog, FileDropzone,
                      CopyButton, DownloadButton, ShareButton, PasteButton,
                      CodeEditor, MergeEditor, OutputPanel, ToolCard, CapabilityNotice
  components/home/    HomeServerView, HomeSearch, ServerToolCard, CategoryView, LoginForm, ShareLanding
  lib/client/         storage/prefs (theme), hooks (capabilities, hash state, prefill), share, share-in, back-dismiss
  lib/server/         guard, safe-fetch, ip, rate-limit, auth, config, headers, log, csp, server-storage (SQLite)
  proxy.ts            Next.js 16 proxy (tool 404s, auth redirects, per-request CSP nonce)
public/sw.js  public/pdfjs/  public/wasm/  public/ocr/  public/qpdf/  public/heic/  public/icons/
```

### 7.2 Tool registry contract

```ts
export type ToolMeta = {
  slug: string;            // /t/<slug>; never renamed, aliases redirect
  name: string;
  description: string;
  category: CategoryId;
  keywords: string[];      // search synonyms, e.g. "link to qr"
  icon: LucideIcon;
  runtime: 'client' | 'server' | 'server+storage';
  requires?: ('secure-context' | 'camera' | 'webcodecs' | 'desktop')[];
  sensitive?: boolean;     // never persisted, never placed in the URL
  risk?: 'abuse';          // disabled unless the owner opts in
  status: 'stable' | 'beta';
  accepts?: (pasted: string) => number;      // 0..1 score for "paste anything"
  shareTarget?: ('url' | 'text' | 'image' | 'pdf')[];  // what it can receive from the share sheet
};
```

`requires: 'desktop'` hides a tool on phones (screen recorder). `shareTarget` decides which tools are offered when content is shared into the app.

### 7.3 Keeping 100 tools out of the bundle

1. `meta.ts` never imports tool code. A lint rule and a registry test enforce this.
2. The lazy-loading map lives in a Client Component; Next.js does not code-split when a Server Component dynamically imports a Client Component ([guide](https://nextjs.org/docs/app/guides/lazy-loading)).
3. Tool discovery uses `import.meta.glob` (Turbopack, since 16.3). Fallback: a generated registry file. **Decision: explicit generated loader map + auto-wiring `pnpm new-tool` (the fallback).**
4. Heavy libraries load inside the tool with `await import()` at the point of use.
5. CodeMirror is one shared lazy component.
6. All WASM and worker files are served from the app itself, never a CDN. **AVIF codec and ZXing reader are vendored in `public/wasm/`, PDF.js in `public/pdfjs/`, OCR assets in `public/ocr/`, qpdf in `public/qpdf/` and the HEIC decoder in `public/heic/`, each with licences.**
7. CI enforces the budget in section 6.7.

### 7.4 Workers and WASM

`new Worker(new URL('./worker.ts', import.meta.url))`, wrapped with `comlink`. Used for hashing, image codecs, PDF work, Prettier, zip, barcode detection, bcrypt/Argon2 and regex testing. **Implemented: hashing (text + streamed files), image conversion/compression/cropping, PDF merging/splitting/organising/images-to-PDF/signing, code formatting, bcrypt/Argon2 and timeout-guarded regex testing use workers; barcode detection runs in the scanner chunk with self-hosted WASM; the PDF.js worker is vendored at `public/pdfjs/pdf.worker.min.mjs`.**

### 7.5 Client state

- Theme preference (`system`, `light`, `dark`) in localStorage under a versioned key; no user library and no export/import.
- Shareable tool state goes in the URL hash only, never the query string, so it stays out of server logs.
- Tools marked `sensitive` persist nothing.

*Implementation:* `oneapp:v1:prefs` stores only `{ version, theme }`; there is no Settings page or export/import; prefill links use `#i=<base64url>`; unit converter state uses `#s=<base64url JSON>`; passwords, UUIDs, hashes, scanner results and DNS inputs are never written to storage or the URL. The encrypted pastebin keeps its AES-GCM key in the URL `#` fragment and uploads only ciphertext — the Phase 4 E2E test asserts the read API response does not contain the plaintext or key.

### 7.6 Server side

- **One entry point.** A single Route Handler dispatches to each tool's `server.ts`.
- **One guard on every call:** tool enabled, auth, rate limit, input validation (`zod`), body-size cap, timeout, log.
- **Storage.** One SQLite file under `/data` for pastes, short links and file metadata; an hourly expiry sweep. Prefer built-in `node:sqlite`; fall back to `better-sqlite3` behind the same interface.

*Implementation:* `app/api/tools/[slug]/[action]/route.ts` + `lib/server/guard.ts`; 64 KB default body cap (512 KB for paste creation), 12 s tool timeout, per-IP and global fixed-window limits, concurrency cap, structured JSON logs without user input. Storage is implemented in `lib/server/server-storage.ts` with built-in `node:sqlite` (WAL, schema for `pastes`/`short_links`/`file_drops`, `DATA_DIR/oneapp.sqlite` + `DATA_DIR/drops/`), per-read expiry cleanup and an hourly `unref`'d sweep; the file-drop upload route enforces `FILEDROP_MAX_BYTES`, and paste creation enforces `PASTE_MAX_BYTES`.

### 7.7 SSRF protection

All outbound traffic goes through one module ([OWASP cheat sheet](https://cheatsheetseries.owasp.org/cheatsheets/Server_Side_Request_Forgery_Prevention_Cheat_Sheet.html)):
- http/https only, ports 80 and 443 by default.
- Resolve the name once, check every returned address, connect only to the checked address.
- Block loopback, private, link-local, multicast, IPv4-mapped and NAT64 ranges and cloud metadata addresses.
- Follow redirects manually, re-checking each hop, three at most.
- Cap response size and time; send no cookies or credentials.
- The same check applies to raw TLS and WHOIS sockets.
- `ALLOW_PRIVATE_TARGETS=true` is an explicit opt-in for home-lab owners.

*Implementation:* `lib/server/safe-fetch.ts` + `ip.ts`, with 58 SSRF/address/fetch tests (including local fixture server for redirects, size cap, timeout, loopback refusal and mixed DNS answers). Used by the Phase 3 server tools (RDAP domain lookup, HTTP check, redirect tracer, link preview); TLS and DNS tools use guarded `node:tls`/`node:dns`, and what's-my-ip makes no outbound call.

### 7.8 Abuse protection and access control

- Per-IP and global rate limits (in memory), a concurrency cap, and `TRUST_PROXY_HOPS` so the client IP is read correctly behind a proxy.
- `AUTH_MODE=none` (default), `password` (one shared password, signed cookie), or `proxy` (trust a header from Authelia, Authentik or similar).
- `AUTH_SCOPE=all` or `server-tools`, so a public instance can leave browser tools open and lock the server ones.
- The check runs in `proxy.ts` and again inside the guard, because middleware has been bypassable before ([CVE-2025-29927](https://nvd.nist.gov/vuln/detail/CVE-2025-29927)).

*Implementation:* all listed; `ALLOW_ABUSE_TOOLS` (off by default) gates the risk-flagged URL shortener (#92) and file drop (#93), which are hidden from the UI, return 404 on their pages, and are rejected by the API guard until explicitly enabled. Password hashing is scrypt (`pnpm hash-password`); sessions are HMAC-signed HttpOnly cookies (30 days).

### 7.9 Browser security policy

- `connect-src 'self'`, `img-src 'self' data: blob:`, `form-action 'self'`, `object-src 'none'`, `frame-ancestors 'none'`, plus `'wasm-unsafe-eval'` for WASM.
- Per-request nonce policy in `src/lib/server/csp.ts`, attached by `proxy.ts` as `Content-Security-Policy` plus `x-nonce`: `script-src 'self' 'nonce-<nonce>' 'strict-dynamic' 'wasm-unsafe-eval'` (no `'unsafe-inline'` for scripts; `'unsafe-eval'` only in dev), and the theme script in `app/layout.tsx` receives the nonce. `next.config.ts` no longer emits CSP.
- User-supplied HTML, Markdown and SVG previews render in sandboxed iframes.

### 7.10 Instance settings at runtime

`NEXT_PUBLIC_` variables are fixed at build time, so the app uses none. The server reads settings per request and passes them into the page; `proxy.ts` returns 404 for disabled tools. **Implemented.**

### 7.11 Alternatives rejected

- **Static export + nginx:** small and safe, but no server tools, auth or runtime settings. Kept as a later "lite" image.
- **One route folder per tool:** 100 boilerplate page files for no gain.
- **Query-string state:** leaks input into access logs.
- **Server Actions for server tools:** harder to rate-limit and test.
- **A database ORM:** three tables do not justify one.
- **Separate mobile and desktop UIs:** doubles the work; one responsive set of shared components instead.

---

## 8. Self-hosting

- **Image.** Next.js standalone output, three-stage build on `node:26-slim`, non-root, amd64 and arm64.
- **Size.** Expect 230 to 300 MB (inference from the official example at about 226 MB). OmniTools is 28 MB. *Measured in this build: **454 MB uncompressed** (`oneapp:1`, arm64) — the `node:26-slim` base plus ~48 MB of app layers (standalone output, static chunks, public WASM/icons). Trimming the base image or moving heavy optional Next binaries out of the standalone trace is a follow-up; it is still a single self-contained image.*
- **Compose.**

```yaml
services:
  oneapp:
    image: ghcr.io/OWNER/NAME:1
    ports: ["3000:3000"]
    environment:
      SERVER_TOOLS: "on"          # off = browser-only instance
      DISABLED_TOOLS: "url-shortener,file-drop"
      AUTH_MODE: "none"           # none | password | proxy
      TRUST_PROXY_HOPS: "1"
    volumes: ["oneapp-data:/data"]    # only for paste / shortener / file drop
    read_only: true
    tmpfs: ["/tmp", "/app/.next/cache"]
    cap_drop: [ALL]
    security_opt: ["no-new-privileges:true"]
    restart: unless-stopped
volumes: { oneapp-data: {} }
```

*Implementation note:* the repo's `docker-compose.yml` builds locally (`build: .`, `image: oneapp:1`) so `docker compose up --build`
works without a GHCR image; replace `build` with `image: ghcr.io/OWNER/NAME:<tag>` once published. The Dockerfile installs pnpm with npm
because `node:26-slim` no longer bundles corepack.

- **Configuration.**
  - Tools: `SERVER_TOOLS`, `ENABLED_TOOLS`, `DISABLED_TOOLS`, `DISABLED_CATEGORIES`, `ALLOW_ABUSE_TOOLS` (off by default; gates URL shortener and file drop).
  - Access: `AUTH_MODE`, `AUTH_PASSWORD_HASH`, `AUTH_SCOPE`, `SESSION_SECRET`.
  - Network: `TRUST_PROXY_HOPS`, `ALLOW_PRIVATE_TARGETS`, `RATE_LIMIT_PER_MIN`, `DNS_RESOLVERS`.
  - Storage: `DATA_DIR`, `PASTE_MAX_BYTES`, `FILEDROP_MAX_BYTES`.
  - Other: `APP_NAME`, `LOG_LEVEL`, and an optional mounted `CONFIG_FILE` for the default theme only (`{"theme":"system"}`).
- **HTTPS is effectively required**, and matters most on phones: without it there is no camera, no install, no offline and no clipboard paste. Docs include Caddy, nginx and Traefik snippets, plus a Tailscale/local-certificate note for home networks.
- **Sub-path hosting.** `BASE_PATH` build argument only; a subdomain is recommended.
- **Updates.** Tags `1`, `1.x`, `1.x.y` and `latest`. Rollback is pinning the previous tag.
- **Patching.** Next.js ships scheduled monthly security releases; Renovate applies them.

*Implementation:* in-app `/docs/https` guide added; `.env.example` documents every variable; suggested extra envs `GLOBAL_RATE_LIMIT_PER_MIN`, `GLOBAL_CONCURRENCY`, `ALLOW_ABUSE_TOOLS`, `AUTH_PROXY_HEADER`, `APP_VERSION`, `CONFIG_FILE` (theme only).

---

## 9. Roadmap

| Phase | Status | Outcome | Definition of done / evidence |
|---|---|---|---|
| **0. Spikes** (about 1 week) | **In progress** — notes written, real-device checks pending | Technical unknowns settled | Each is a throwaway branch and a one-paragraph decision note: (a) `import.meta.glob` gives one chunk per tool — **chose generated loader fallback, verified code-split**; (b) worker + WASM runs under Turbopack with the security policy on — **done (hash, PDF, AVIF, ZXing)**; (c) CSP policy chosen — **static first, later upgraded to per-request nonce via `proxy.ts` + `x-nonce`**; (d) runtime settings reach a prerendered page — **done via per-request server config**; (e) service worker works on a production build — **done + offline Playwright test**; (f) `node:sqlite` works in standalone output — **done in Phase 4: `node:sqlite` storage + hourly expiry sweep under `DATA_DIR`, covered by unit and E2E tests**; (g) **mobile shell prototype** (bottom nav, search sheet, drawer, sticky action bar, keyboard handling) checked on a real iPhone and a real Android phone — **prototype built, emulation passes, real-device pending**; (h) **Web Share with a file and share target** confirmed per platform — **file share out implemented, link/text and POST file share-in implemented via service worker, real-device confirmation pending**. Decisions: [`docs/phase-0.md`](./phase-0.md). |
| **1. Shell + 14 tools** (3 to 4 weeks) | **Implemented; real-device sign-off pending** | Usable daily driver on phone and desktop | Mobile-first shell and shared tool components ✅; search with "paste anything" ✅; theme toggle (System → Light → Dark) ✅; HTTPS notice ✅; the 14 **[1]** tools ✅ (unit tests for every `logic.ts`, registry contract enforced); Docker image and compose published — **Docker image built (454 MB) and run locally read-only with dropped capabilities; compose file and health check verified; GHCR publishing workflow not added**; CI green including the mobile checks in section 10 — **workflow defined; locally typecheck/lint/unit/licence/build/budget/Playwright Chromium profiles/offline/acceptance pass; WebKit job not executed in this container; Lighthouse CI ran locally and reports home 0.98 / QR 0.99 performance with LCP 0.94 s / 0.78 s and TBT 152 ms / 135 ms (median of 3), so performance is enforced as an error while LCP/TBT are advisory warnings**. **Acceptance test: on a phone, paste a link, get a QR code, and share the image to another app in under 10 seconds** — automated equivalent passes in **5.7–8.2 s** in phone Chromium (share falls back to PNG download headless); system share sheet and physical-device run pending. |
| **2. To about 50 tools** | **Done — 50/50 tools live; Android real-device confirmation pending** | Text, data, encode, generators, colour, date, maths | `pnpm new-tool` scaffolder ✅; contributor guide ✅ (README); bundle budget enforced ✅; **installable app ✅, offline for visited tools ✅, share target on Android for links/text/files ✅** (POST multipart files implemented via service worker; physical Android confirmation pending). Tool count: **50 / ~50** (36 Phase 2 tools added). |
| **3. To about 85 tools** | **Done — 34 tools added; currency converter and other deferred items completed in Phase 4; real-device sign-off and 1.0 tag pending** | Images, PDF, remaining network lookups | 34 Phase 3 tools added (8 images, 7 PDF, 7 server lookups, 12 other browser tools); all 84 then-live tools passed desktop Chromium smoke and the 34 new tools phone Chromium smoke; SSRF test suite passes — **module + 58 tests in place and used by the guarded server lookups**; rate limits and password mode shipped ✅; large-file handling verified on phones — **caps/warnings/workers in place, real-device pass pending**; nonce CSP, timeout-guarded regex worker and PBKDF2 600k landed; currency converter (#77) later completed in Phase 4 with cached ECB rates; 1.0 not tagged. |
| **4. To 100 tools** | **Done — 100/100 tools live** | Pastebin, shortener, file drop, video/audio, OCR, PDF protect | All 16 remaining tools added (WiFi QR, barcode, HEIC, OCR, PDF protect, currency, encrypted pastebin, URL shortener, file drop, voice/screen recorder, webcam/mic test, video/audio editor, ZIP, file-type/hex); SQLite storage + hourly expiry sweep tested by unit and E2E tests; URL shortener/file drop risk-flagged and off by default; self-hosted OCR/qpdf/HEIC assets verified under CSP; backup/restore docs remain a follow-up beyond copying `/data`. |
| **5. Later** | **Not started** | Translations, "lite" static image, tool chaining | Decided after 1.0 feedback. |

Rough pace for one person part-time (inference): about ten simple tools a week, two or three a week for image, PDF and server tools.

---

## 10. Testing: how 100 tools stay working on every screen

- **Unit tests** (Vitest) on every `logic.ts`; CI fails if a tool has no tests.
- **Registry test:** unique slugs, valid categories, metadata imports nothing heavy.
- **Generated smoke test** (Playwright) visits every tool in three profiles: phone WebKit (iPhone size), phone Chromium (Pixel size) and desktop. It fails on:
  - a console error;
  - a security-policy violation;
  - any request to another origin;
  - an accessibility violation (axe);
  - **horizontal page overflow at 360 px;**
  - **an interactive element smaller than 44 x 44 px.**
- **Lighthouse mobile** in CI against the budgets in section 6.7. **Current result: bundle budget passes (158.0 / 160.9 KB gzip against the 170 KB limit); Lighthouse medians are home 0.98 / 0.94 s LCP / 152 ms TBT and QR 0.99 / 0.78 s / 135 ms, with performance enforced as an error and LCP/TBT advisory warnings.**
- **Real-device pass** on iOS Safari and Android Chrome at the end of each phase, because emulation does not catch keyboard, camera, share-sheet and install behaviour.
- **Server tools:** handler tests with mocked network; SSRF suite (private ranges, rebinding, redirect hops).

*Current test evidence:* **1033 unit tests across 133 files** (every tool's `logic.ts` and registry contract, plus `tests/unit` and server-tool tests: SSRF, auth, rate limit, client IP headers, DNS/email DNS, SQLite storage, config/abuse gating, theme storage/config, image/PDF helpers) — all pass; navigation spec passes 18 tests across desktop and phone Chromium (home order, search, removed `/favourites`/`/settings` 404s, theme toggle cycle/persistence, manifest, share landing, category pages, docs/404); phase-4 spec adds 6 tests across desktop and phone Chromium (encrypted pastebin create/read/decrypt and ciphertext-only API, URL shortener redirect + 404, file drop upload/download attachment + 404); Playwright smoke is generated from the registry for all 100 tools and passes all 100 in desktop Chromium and phone Chromium 360 × 800; `phone-webkit` project is configured and runs in CI, not locally (missing root libraries in this container); feature flows (JSON, Base64, diff, word count, password, IDs, hash/HMAC/file in worker, image WebP+AVIF in worker, PDF merge in worker, QR image scan, DNS UI, timestamp, unit hash state, QR download) pass; navigation, share landing, manifest, offline service worker, share-in POST flow (`tests/e2e/share-in.spec.ts`), phone acceptance, Phase 2 flows (case, number bases, percentage/tip, gradients, Compose, regex, scratchpad autosave, JSON→TypeScript, JSONPath, SQL/code formatting, timezone/date/cron) and Phase 3 flows (image compression/crop/redaction/favicons/SVG, split/organise/images-to-PDF/PDF-to-images/metadata/sign, RDAP/SSL/HTTP/redirect/link-preview/email-DNS server lookups, what's-my-ip, emoji, escapes, bcrypt/Argon2, keys/certificates, palette/CSS units, timer/world clock/scientific/loan, user-agent; timeout-guarded regex worker and PBKDF2 600k) pass; the per-request nonce CSP is enforced across the suite. Smoke tests also caught and drove fixes for a real label/name axe mismatch, ActionBar overflow, PDF viewer surprise download, wrong image format badge while converting, a CDN WASM fetch in the barcode library, and a 20 px Wi-Fi QR hidden-network checkbox replaced with a 44 px switch in Phase 4.

**Per-tool definition of done.**
1. Logic has unit tests.
2. Works one-handed at 360 px: no sideways scroll, actions in the sticky bar, correct keyboard type on each field.
3. Copy, Download and Share work (Share where the browser supports it).
4. Passes the smoke test in all three profiles.
5. Capability notice shown if it needs HTTPS, camera or desktop.
6. PR checklist ticked: privacy, licence, bundle size.

*Phase 1 status against the checklist:* (1) ✅ every tool; (2) ✅ automated phone checks; (3) ✅ for text/code tools, Download/Share for file tools; binary tools provide Download + Share (no useful Copy semantics); (4) Chromium profiles ✅, WebKit pending CI; (5) ✅ capability notices; (6) licences + budget checks automated, privacy enforced by CSP tests.

**Adding tool #101.**
1. Run `pnpm new-tool <slug>` to create the folder.
2. Fill in `meta.ts`.
3. Write `logic.ts` and its tests.
4. Build `tool.tsx` from the shared tool components (which bring the mobile behaviour).
5. Add `server.ts` only if the tool needs the server.
6. Run `pnpm test` and the smoke test.
7. Open a PR.

No central file needs editing. *`pnpm new-tool` wires `registry.ts` and `loaders.client.tsx` automatically.*

---

## 11. Licence (decided)

- **Project licence: MIT.**
- **Dependency rule: permissive only** (MIT, Apache-2.0, BSD, ISC, 0BSD), enforced by a licence allow-list in CI.
- **Known exceptions / licence decisions:**
  - `heic-to` is LGPL-3.0: not used; HEIC conversion uses `@keeratita/heic-converter` 0.6.3 (MIT) with a self-hosted decoder WASM (`public/heic/`).
  - `mediabunny` is MPL-2.0 (file-level copyleft): used unmodified as an approved dependency with an explicit allow-list entry.
  - `ua-parser-js` must stay on 1.x (2.x is AGPL).
  - `@imgly/background-removal` is AGPL: excluded.
  - `qpdf-run` (MIT) bundles qpdf 11.10.0 (Apache-2.0); `tesseract.js` / `tesseract.js-core` and the English fast model are Apache-2.0. Both are self-hosted under `public/qpdf/` and `public/ocr/` with licence files.
- **Not copied from GPL/AGPL projects.** IT-Tools, jam-dev-utilities, VERT and BentoPDF are references for ideas only; no code is taken from them.

*Implementation:* `scripts/check-licenses.mjs` checks `pnpm licenses list --prod --json` against the permissive allow-list. Reviewed exceptions currently in use: `caniuse-lite` (CC-BY-4.0 data), `argparse` (Python-2.0, permissive, transitive via `yaml`), `sax` 1.6.1 (BlueOak-1.0.0, transitive via `svgo`), `mediabunny` 1.66.7 (MPL-2.0, unmodified Phase 4 dependency), and Next.js's optional `sharp`/libvips (LGPL-3.0-or-later; unused at runtime, dev-only icon script). Vendored notices: AVIF codec (Apache-2.0), ZXing reader (MIT), PDF.js worker (Apache-2.0, `public/pdfjs/LICENSE`), OCR `tesseract.js`/core and fast English model (Apache-2.0, `public/ocr/LICENSE-tesseract*.txt`), `qpdf-run` (MIT) + qpdf 11.10.0 (Apache-2.0, `public/qpdf/LICENSE-qpdf*.txt`) and HEIC decoder (`@keeratita/heic-converter` MIT, `public/heic/LICENSE.txt`). `pnpm check:licenses` passes with **332 production packages**, including Phase 4 runtime dependencies `bwip-js` 4.11.4 (MIT), `@keeratita/heic-converter` 0.6.3 (MIT), `tesseract.js` 7.0.0 (Apache-2.0), `qpdf-run` 0.2.1 (MIT), `mediabunny` 1.66.7 (MPL-2.0 reviewed exception), `gifenc` 1.0.3 (MIT) and `file-type` 22.3.0 (MIT).

---

## 12. Risks and open decisions

**Risks.**

| Risk | Likelihood / cost | Mitigation |
|---|---|---|
| Features dead on plain HTTP, worst on phones | High / medium | Detection and notice; docs push HTTPS |
| iOS Safari behaves differently from emulation | High / medium | Real-device pass each phase; capability flags |
| A library quietly loads from a CDN | High / high | Security policy plus the per-tool smoke test. **Already caught `barcode-detector`'s default jsDelivr WASM; now self-hosted and covered by an image-scan test.** |
| Large files crash the tab on phones | Medium / medium | Size caps, workers, warnings |
| Next.js server vulnerabilities | Certain / medium | Automated updates; `SERVER_TOOLS=off`; auth |
| Turbopack breaks a WASM library | Medium / medium | Phase 0 spike; avoid ffmpeg.wasm. **Hit with `@jsquash/avif`: solved by vendoring the codec and runtime-loading it.** |
| SSRF bypass | Low / high | Single fetch path, test suite, private targets off |
| Public instance abused | Medium / high | Risky tools off; rate limits; password scope |
| Copyleft dependency slips in | Medium / medium | CI licence allow-list |
| Maintenance of 100 tools | High / medium | Shared components, generated tests, budgets |

**Decided.**

| Decision | Outcome |
|---|---|
| Licence | MIT |
| UI priority | Mobile first |
| Stack | Next.js + shadcn/ui (Base UI primitives) + TypeScript |

**Still open.**

| Decision | Recommendation |
|---|---|
| Project name | Confirm "OneApp" or choose another; check GitHub, npm, Docker Hub and a domain first |
| URL shortener and file drop | Built in Phase 4 and kept off by default; enable only if wanted personally (`ALLOW_ABUSE_TOOLS=on`) |
| Where the project lives | Local folder and whether to create a GitHub repo — **currently a local folder, not a git repo** |
| Component base | Base UI, the current shadcn default |
| Public demo instance | Yes, browser-only (`SERVER_TOOLS=off`) |
| Favourites across devices | Removed — not planned; OneApp is a public multi-user utility with no per-user favourites or sync |
| Translations | Structure now, translate after 1.0 |
| Stopgap | Deploy `sharevb/it-tools` or OmniTools today |

**Research gaps.**
- The mobile platform claims in section 6.8 come from memory and are confirmed in Phase 0. **Still open for real devices.**
- Browser support tables for BarcodeDetector and WebCodecs were not checked.
- ESLint and Biome versions were not checked. **Resolved for implementation: ESLint 9.39.5 + eslint-config-next 16.5.1.**
- 10015.io and tiny-helpers were not researched.
