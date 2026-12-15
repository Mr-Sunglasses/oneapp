# Self-hosted HEIC decoder WASM

Served from the app itself (never a CDN) so HEIC conversion works offline and
under the security policy's `connect-src 'self'`.

## Contents

- `heic-decoder.wasm` — unmodified copy of `@keeratita/heic-converter@0.6.3/dist/heic-decoder.wasm` (625,902 B)
- `LICENSE.txt` — MIT licence for `@keeratita/heic-converter`

Source: <https://github.com/keeratita/heic-converter> (MIT). The upstream
README documents that the decoder is compiled from libheif and libde265 with
Emscripten `-s DYNAMIC_EXECUTION=0` (no `eval` or `new Function` in the glue).
The distribution's JS glue chunk and this WASM come from one `emcc` build and
are ABI-coupled; re-copy both together when upgrading the package.

SHA-256:
`dea50eefb15df79e4ccc63fd66a95ffb151f6d5f9204a095f7456c122b899cc8`

## Usage

The package's default glue resolves `heic-decoder.wasm` relative to its own
emitted chunk (`new URL("heic-decoder.wasm", import.meta.url)`). To keep the
binary at a stable, basePath-aware same-origin URL independent of bundler
asset emission, pass a `LibheifDecoder` with `locateFile`:

```ts
import { convertHeic, LibheifDecoder } from '@keeratita/heic-converter';

const decoder = new LibheifDecoder({
  locateFile: () => `${config.basePath}/heic/heic-decoder.wasm`,
});
try {
  const jpeg = await convertHeic(file, { to: 'jpeg', quality: 0.9, decoder });
} finally {
  decoder.free();
}
```

Injected decoders are owned by the caller and never freed by the library; for
concurrent or batch use create one decoder per call, or rely on the default
decoder if the bundler emits and serves the WASM chunk correctly.
