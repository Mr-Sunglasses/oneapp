/// <reference lib="webworker" />
import * as Comlink from 'comlink';
import { encodeWav } from './logic';

/**
 * Encodes the (already trimmed) channel data as a 16-bit PCM WAV file off the
 * main thread. Channel buffers arrive via transfer and the result buffer is
 * transferred back, so the UI stays responsive on large clips.
 */
async function encodeWavChannels(channels: Float32Array[], sampleRate: number): Promise<ArrayBuffer> {
  const buffer = encodeWav(channels, sampleRate);
  return Comlink.transfer(buffer, [buffer]);
}

Comlink.expose({ encodeWav: encodeWavChannels });
