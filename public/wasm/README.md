# WASM codecs

These files are served from the app itself (plan section 7.3: never a CDN).

## AVIF codec

- `avif_enc.js`, `avif_enc.wasm` — AVIF encoder (Squoosh / libavif via `@jsquash/avif` 2.1.1)
- `avif_dec.js`, `avif_dec.wasm` — AVIF decoder
- `AVIF-LICENSE.txt` — Apache-2.0 licence and notices

Source: <https://github.com/jamsinclair/jSquash> (`packages/avif`), itself repackaged from the Squoosh AVIF codec.
The files are unmodified. `src/tools/image-converter/worker.ts` loads the JS glue at runtime with a dynamic import and
passes a `locateFile` hook so the matching `.wasm` is fetched from this directory.

Only the single-threaded builds are shipped, so no `SharedArrayBuffer` or cross-origin isolation is needed.

## ZXing reader (QR and barcode scanning)

- `zxing_reader.wasm` — ZXing-C++ reader build used by `barcode-detector` 3.2.6 (or its transitive `zxing-wasm` 3.1.9, MIT)
- `ZXING-LICENSE.txt` — MIT licence

The scanner calls `prepareZXingModule({ overrides: { locateFile } })` so the worker fetches this file from
`<basePath>/wasm/zxing_reader.wasm` instead of the library's default jsDelivr CDN URL. That keeps the security policy's
`connect-src 'self'` intact and lets image scanning work offline after the first visit.
