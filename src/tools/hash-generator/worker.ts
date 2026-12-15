/// <reference lib="webworker" />
import * as Comlink from 'comlink';
import {
  createHMAC,
  createMD5,
  createSHA1,
  createSHA256,
  createSHA3,
  createSHA512,
  type IHasher,
} from 'hash-wasm';
import type { HashAlgorithm } from './logic';

type HashWorkerApi = {
  hashText(text: string, algorithm: HashAlgorithm, hmacKey?: string): Promise<string>;
  hashFile(
    file: File,
    algorithm: HashAlgorithm,
    hmacKey: string | undefined,
    onProgress: (fraction: number) => void,
  ): Promise<string>;
};

function factory(algorithm: HashAlgorithm): Promise<IHasher> {
  switch (algorithm) {
    case 'MD5':
      return createMD5();
    case 'SHA-1':
      return createSHA1();
    case 'SHA-256':
      return createSHA256();
    case 'SHA-512':
      return createSHA512();
    case 'SHA3-256':
      return createSHA3(256);
    default:
      throw new Error('Unsupported algorithm');
  }
}

async function createHasher(algorithm: HashAlgorithm, hmacKey?: string): Promise<IHasher> {
  if (hmacKey !== undefined && hmacKey !== '') {
    return createHMAC(factory(algorithm), new TextEncoder().encode(hmacKey));
  }
  return factory(algorithm);
}

const api: HashWorkerApi = {
  async hashText(text, algorithm, hmacKey) {
    const hasher = await createHasher(algorithm, hmacKey);
    hasher.init();
    hasher.update(new TextEncoder().encode(text));
    return hasher.digest('hex');
  },

  async hashFile(file, algorithm, hmacKey, onProgress) {
    const hasher = await createHasher(algorithm, hmacKey);
    hasher.init();
    const reader = file.stream().getReader();
    let read = 0;
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      if (value) {
        read += value.byteLength;
        hasher.update(value);
        onProgress(file.size > 0 ? Math.min(1, read / file.size) : 1);
      }
    }
    onProgress(1);
    return hasher.digest('hex');
  },
};

Comlink.expose(api);
