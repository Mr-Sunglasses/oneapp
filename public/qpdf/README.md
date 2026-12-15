# Self-hosted qpdf assets

These files are served from the app itself (never a CDN), so PDF protect/unlock
works offline and under the security policy's `connect-src 'self'`.

## Contents

- `worker.js` — `qpdf-run@0.2.1/src/worker.js` browser worker
- `lib/qpdf.js` — Emscripten qpdf runtime glue (`qpdf-run@0.2.1/vendor/qpdf/lib/qpdf.js`)
- `lib/qpdf.wasm` — qpdf 11.10.0 WASM binary (`qpdf-run@0.2.1/vendor/qpdf/lib/qpdf.wasm`)
- `LICENSE-qpdf-run.txt` — MIT licence for qpdf-run
- `LICENSE-qpdf.txt` — Apache-2.0 licence for qpdf (Copyright (c) 2005-2024 Jay Berkenbilt)

Source: <https://github.com/RabbitHols/qpdf-run> (qpdf-run 0.2.1, MIT), which
vendors qpdf 11.10.0 (Apache-2.0). The files are unmodified. The worker is
served from `public/` because it is a classic worker that uses
`importScripts(qpdfJsUrl)`, and Emscripten resolves `qpdf.wasm` via
`Module.locateFile`.

## Usage

Pass explicit URLs built from `window.location.origin` and `config.basePath`:

```ts
import { createQpdfRunner } from 'qpdf-run';

const origin = window.location.origin;
const base = `${origin}${config.basePath}/qpdf`;
const qpdf = await createQpdfRunner({
  workerUrl: `${base}/worker.js`,
  qpdfJsUrl: `${base}/lib/qpdf.js`,
  wasmUrl: `${base}/lib/qpdf.wasm`,
});

try {
  const output = await qpdf.runOne({
    input: pdfBytes, // Uint8Array | ArrayBuffer | ArrayBufferView
    inputName: 'input.pdf',
    outputName: 'output.pdf',
    // e.g. ['--linearize', '--', 'input.pdf', 'output.pdf']
    // protect: ['--encrypt', 'user', 'owner', '256', '--', 'input.pdf', 'output.pdf']
    // unlock:  ['--password=user', '--decrypt', '--', 'input.pdf', 'output.pdf']
    args: ['--linearize', '--', 'input.pdf', 'output.pdf'],
  });
} finally {
  await qpdf.destroy();
}
```

`qpdf-run` is browser-only: `createQpdfRunner()` throws
`QPDF_INIT_FAILED: Web Worker is unavailable in this environment.` in Node or
Vitest. Keep pure argument/validation logic in testable helpers and cover
actual PDF operations with Playwright. Its pure exports (`toUint8Array`,
`toArrayBuffer`) are importable in Vitest.

Verified in headless Chromium with the production nonce CSP: `--linearize`,
`--encrypt` and `--decrypt` succeeded using only `/qpdf/` assets on the same
origin.
