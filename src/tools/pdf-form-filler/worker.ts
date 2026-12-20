/// <reference lib="webworker" />
import * as Comlink from 'comlink';
import { UnsupportedCharactersError, fillForm, inspectForm } from './form';
import type { FieldValue } from './logic';

async function fill(data: ArrayBuffer, values: Record<string, FieldValue>, flatten: boolean): Promise<{ ok: true; bytes: ArrayBuffer } | { ok: false; unsupported: string[] }> {
  try {
    const bytes = await fillForm(data, values, flatten);
    const buffer = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer;
    return Comlink.transfer({ ok: true as const, bytes: buffer }, [buffer]);
  } catch (error) {
    if (error instanceof UnsupportedCharactersError) return { ok: false, unsupported: error.fields };
    throw error;
  }
}

Comlink.expose({ inspect: (data: ArrayBuffer) => inspectForm(data), fill });
