# Security Policy

## Reporting a vulnerability

Please report security issues **privately** using GitHub Security Advisories:

https://github.com/Mr-Sunglasses/oneapp/security/advisories/new

Do not open a public issue for a vulnerability. Include steps to reproduce, the affected version or commit, and any relevant
configuration (for example `AUTH_MODE` or `TRUST_PROXY_HOPS`). You can expect an acknowledgement and a fix or mitigation plan for
the latest release.

## Supported versions

Security fixes are provided for the **latest release** only. Use the latest tagged release or `ghcr.io/mr-sunglasses/oneapp:latest`.

## Security model (summary)

- **Browser-only by default.** Most tools run entirely in the browser; files and input never leave the device. Server tools are
  gated behind `SERVER_TOOLS` and a single guarded API dispatcher with auth, per-IP/global rate limits, concurrency and body limits,
  timeouts and Zod validation.
- **SSRF guard.** All outbound server fetches go through one module that resolves and checks every address (blocking loopback,
  private, link-local, multicast, metadata and mapped ranges), pins the connection, re-checks manual redirects, and caps size/time.
  Private targets require an explicit `ALLOW_PRIVATE_TARGETS=true` opt-in.
- **Browser hardening.** A per-request nonce Content-Security-Policy (`script-src 'self' 'nonce-…' 'strict-dynamic'
  'wasm-unsafe-eval'`, no `'unsafe-inline'` scripts, `connect-src 'self'`, `frame-ancestors 'none'`) is attached by `proxy.ts`; user
  HTML/Markdown/SVG previews render in sandboxed iframes. Tests fail on CSP violations or cross-origin requests.
- **Auth modes.** `none` (public, scope via `AUTH_SCOPE`), `password` (one shared scrypt-hashed password, HMAC-signed HttpOnly session
  cookies with `SESSION_SECRET`), and `proxy` (trust a header such as `Remote-User` from an authenticating reverse proxy). `proxy` mode
  must only be used when the app is unreachable except through that proxy. Set `TRUST_PROXY_HOPS` to the exact number of proxies so
  client IPs cannot be spoofed to bypass rate limits.
- **Abuse-flagged tools off by default.** URL shortener and file drop are hidden, return 404, and are rejected by the API unless
  `ALLOW_ABUSE_TOOLS=on`. Encrypted pastebin stores only client-encrypted ciphertext (key stays in the URL fragment).
- **Storage.** SQLite database and drop files live under `DATA_DIR` (`/data` in Docker); persist and back up that volume.
