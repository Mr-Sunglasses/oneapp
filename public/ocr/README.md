# Self-hosted OCR assets

These files are served from the app itself (never a CDN), so the OCR tool works
offline and under the security policy's `connect-src 'self'`.

## Contents

| File | Size | Source |
| --- | ---: | --- |
| `worker.min.js` | 111,307 B | `tesseract.js@7.0.0/dist/worker.min.js` (Apache-2.0) |
| `core/tesseract-core-lstm.wasm.js` | 3,896,484 B | `tesseract.js-core@7.0.0` (Apache-2.0) |
| `core/tesseract-core-simd-lstm.wasm.js` | 3,899,472 B | `tesseract.js-core@7.0.0` (Apache-2.0) |
| `core/tesseract-core-relaxedsimd-lstm.wasm.js` | 3,905,767 B | `tesseract.js-core@7.0.0` (Apache-2.0) |
| `eng.traineddata.gz` | 1,984,273 B | `tessdata_fast` via <https://tessdata.projectnaptha.com/4.0.0_fast/eng.traineddata.gz> (Apache-2.0 tessdata) |
| `LICENSE-tesseract.txt` | 11,357 B | Apache-2.0 licence for tesseract.js |
| `LICENSE-tesseract-core.txt` | 11,358 B | Apache-2.0 licence for tesseract.js-core |

`eng.traineddata.gz` SHA-256:
`18c1ac52b75e35d44735fb6c2a60acfaf23033524653200738e98f0243edb75b`.
It is the fast, LSTM-only English model (uncompressed 4,113,088 B).

The `.wasm.js` core builds embed the WASM binary as base64 inside the JS file,
so no separate `.wasm` files are served. Only the three LSTM variants are
shipped because the tool uses `createWorker('eng', 1)` (OEM 1 = LSTM_ONLY).
Devices without SIMD or relaxed SIMD fall back to `tesseract-core-lstm.wasm.js`.

## Required `createWorker` configuration

Use `config.basePath` from `@/lib/client/config` so sub-path hosting works:

```ts
const base = config.basePath; // '' or e.g. '/oneapp'
const worker = await createWorker('eng', 1, {
  workerPath: `${base}/ocr/worker.min.js`,
  corePath: `${base}/ocr/core`, // must be a directory path, not ending in ".js"
  langPath: `${base}/ocr`, // fetches `${langPath}/eng.traineddata.gz`
  workerBlobURL: false, // use the same-origin classic worker directly
});
```

`gzip` defaults to `true`, matching the `.traineddata.gz` file. The default
`cacheMethod` stores the fetched traineddata in IndexedDB for repeat visits;
set `cacheMethod: 'none'` if that is undesirable.

Verified in headless Chromium with the production nonce CSP: the worker loads
`worker.min.js`, `importScripts` loads the core `.wasm.js`, and the worker
fetches `eng.traineddata.gz` from the same origin.
