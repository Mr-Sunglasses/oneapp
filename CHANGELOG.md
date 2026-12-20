# Changelog

All notable changes to OneApp are documented here. This project follows semantic versioning for release tags.

## 1.2.0 — 2026-12-20

### Added

- Six daily-use tools (Phase 5 batch 1), all browser-only, with no new dependencies:
  - **Discount and tax calculator:** stacked discounts, add or remove sales tax/VAT/GST (with a half-split for CGST/SGST), and original price from a sale price.
  - **Unit price comparison:** price per 100 g / kg / L / fl oz / item across pack sizes and multipacks.
  - **Group expense splitter:** who paid what, partial splits and fewest settle-up payments, saved on the device under `oneapp:v1:expense-splitter`.
  - **Encrypt and decrypt files:** chunked AES-256-GCM with a PBKDF2-SHA-256 key (600,000 iterations) in a documented `.oaenc` format that guards against reordered and truncated chunks; the file name is encrypted too.
  - **Fill PDF forms:** text, checkbox, dropdown, list and radio fields grouped by page, optional flatten, XFA cleanup, and a warning for characters the standard font cannot draw.
  - **Image markup:** arrows, boxes, circles, pen, highlighter, numbered steps and text, exported at full resolution (within the iOS canvas limit).
- `tests/e2e/phase5.spec.ts` covers each new tool's main flow.

### Fixed

- `pnpm new-tool` no longer adds a `loading` option to the generated loader entry; the loader map forbids it because it can duplicate the tool's DOM during hydration.

## 1.1.0 — 2026-12-17

### Added

- `AUTH_PASSWORD`: plaintext alternative to `AUTH_PASSWORD_HASH` (hashed in memory with scrypt).
- `CLIENT_IP_HEADER` (e.g. `cf-connecting-ip`) for per-visitor rate limits behind Cloudflare Tunnel.
- `SEARCH_INDEXING` (default off): `robots.txt` disallow, `X-Robots-Tag`, and `noindex` meta.
- Public deployment docs for Cloudflare Tunnel, Caddy, nginx and Traefik (#32, refs #18).

### Performance

- Home Lighthouse mobile score 0.81→0.98 and QR tool 0.77→0.99; TBT ~800→~150 ms.
- Shared JS on home reduced from 179.7 to 158.0 KB gzip; lazy search overlay and registry.
- Superseded worker jobs are cancelled (#33, fixes #10 #13).

### Security

- Next.js 16.5.2 (fixes GHSA-v3w4-h9c5-whmh proxy auth bypass via duplicate query params,
  GHSA-88fg-wmqf-r2vf, GHSA-v7pf-f7p7-pj9g and others) plus patch dependency updates (#31).

### CI / Release

- Native arm64 release builds (~11→~4 min) (#31).
- Docker Hub pulls via `mirror.gcr.io` (#34).

## 1.0.1 — 2026-12-16

### Fixed

- Transient duplicate tool mount caused by streamed Suspense boundaries racing hydration (duplicate DOM ids / double side
  effects) (#30).

### Added

- Navigation pending feedback: per-link pending state and a delayed top progress bar, with reduced-motion support (#30).

### CI

- Parallel sharded Playwright jobs and browser + Next build caching, cutting CI time from ~6.5 to ~3 minutes (#29).
- e2e flake fixes.

## 1.0.0 — 2026-12-16

First production release of OneApp: a self-hosted, mobile-first essentials toolbox with **100 tools**, shipped as a
multi-arch (linux/amd64, linux/arm64) container image.

### Highlights

- **100 tools** across everyday, developer, media and sharing categories, with a runtime tool registry and per-tool
  enable/disable controls.
- **Self-hosted deployment:** Next.js standalone image, non-root runtime user, `/data` volume for SQLite and file drops,
  health check on `/api/health`, and a compose example with a read-only root filesystem.
- **Access modes:** `none`, `password` (scrypt hash + HMAC-signed HttpOnly sessions) and `proxy` (trusted header from an
  authenticating reverse proxy), with `AUTH_SCOPE` to restrict or open browser tools.

### Security hardening

- Fix link-preview ReDoS by bounding and simplifying input matching (and timeout/size limits on previews).
- Stream and bound file-drop uploads and downloads instead of buffering whole files in memory.
- File-drop total storage quota (`FILEDROP_MAX_TOTAL_BYTES`, HTTP 507 when full), hourly expiry sweep and per-IP/concurrency
  download limits (#16, PR #21).
- Login rate limiting alongside the shared per-IP/global server-tool limits.
- SSRF-guarded server-side fetches: resolve and check every address (loopback, private, link-local, multicast, metadata,
  mapped ranges), pin connections, re-check redirects and cap size/time. Private targets require `ALLOW_PRIVATE_TARGETS=true`.
- Per-request nonce Content-Security-Policy with sandboxed user-content previews.
- Session TTL and server-side session version (`SESSION_TTL_HOURS`, `SESSION_VERSION`) so all sessions can be revoked
  without rotating `SESSION_SECRET` (#19, PR #21).
- Startup warning when `TRUST_PROXY_HOPS=0` collapses rate limiting into a single shared bucket (#17, PR #21).

### Reliability and limits

- Guard image decoders against decompression bombs by parsing image headers before full decode (#11, PR #22).
- Cap audio editor memory (30-minute duration limit and 100 MB input guard before decode) and encode WAV in a worker
  (#12, PR #22).
- Cap input sizes and debounce/defer heavy synchronous text work on large pastes (#14, PR #23).
- Keep same-name files in ZIP and Merge PDF instead of silently dropping entries with matching names and sizes (#15, PR #23).
- 100 tools with unit, Playwright and Lighthouse coverage; licence and bundle-budget checks in CI.

### Dependencies

- `ua-parser-js` 1 → 2.0.11 (now AGPL-3.0-or-later; reviewed and documented in `README.md` and `SECURITY.md`; unmodified
  dependency for the user-agent parser tool) (#6).
- `eslint` 9 → 10.17.0 (#7).
- GitHub Actions major updates: `actions/checkout` v7 (#3), `actions/upload-artifact` v7 (#4),
  `docker/setup-qemu-action` v4 (#5), `docker/login-action` v4 (#2), `docker/setup-buildx-action` v4 (#26),
  `docker/metadata-action` v6 (#27), `docker/build-push-action` v7, `actions/setup-node` v7 (#24),
  `pnpm/action-setup` v6 (#1), `browser-actions/setup-chrome` v2 (#28).
- TypeScript major updates are ignored in Dependabot configuration.
