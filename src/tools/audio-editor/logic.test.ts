import { describe, expect, it } from 'vitest';
import {
  AUDIO_FORMATS,
  audioDurationLimitMessage,
  audioFileSizeError,
  audioOutputName,
  channelLabel,
  downsamplePeaks,
  editableDuration,
  encodeWav,
  formatClock,
  formatSampleRate,
  formatSecondsInput,
  isAudioFormatAvailable,
  MAX_AUDIO_DURATION_SECONDS,
  parseTimeInput,
  resolveTrimRange,
  trimToSampleRange,
  validateAudioDuration,
  validateAudioFile,
} from './logic';

function ascii(view: DataView, offset: number, length: number): string {
  let text = '';
  for (let i = 0; i < length; i++) {
    text += String.fromCharCode(view.getUint8(offset + i));
  }
  return text;
}

describe('validateAudioFile', () => {
  it('accepts common audio types and extensions', () => {
    expect(validateAudioFile({ name: 'song.mp3', type: 'audio/mpeg', size: 1024 })).toEqual({ ok: true });
    expect(validateAudioFile({ name: 'voice.m4a', type: 'audio/mp4', size: 1024 })).toEqual({ ok: true });
    expect(validateAudioFile({ name: 'clip.wav', type: '', size: 1024 })).toEqual({ ok: true });
    expect(validateAudioFile({ name: 'track.flac', type: 'application/octet-stream', size: 1024 })).toEqual({ ok: true });
  });

  it('rejects non-audio files, empty files and oversized files', () => {
    expect(validateAudioFile({ name: 'video.mp4', type: 'video/mp4', size: 1024 })).toMatchObject({ ok: false });
    expect(validateAudioFile({ name: 'image.png', type: 'image/png', size: 1024 })).toMatchObject({ ok: false });
    expect(validateAudioFile({ name: 'empty.wav', type: 'audio/wav', size: 0 })).toMatchObject({ ok: false });
    expect(validateAudioFile({ name: 'huge.wav', type: 'audio/wav', size: 150 * 1024 * 1024 })).toMatchObject({ ok: false });
  });

  it('warns about large files without rejecting them', () => {
    const result = validateAudioFile({ name: 'long.mp3', type: 'audio/mpeg', size: 40 * 1024 * 1024 });
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.warning).toMatch(/large audio/i);
  });
});

describe('audio duration and size limits', () => {
  it('caps audio duration at 30 minutes and explains the limit', () => {
    expect(MAX_AUDIO_DURATION_SECONDS).toBe(30 * 60);
    expect(validateAudioDuration(30 * 60)).toBeNull();
    expect(validateAudioDuration(1)).toBeNull();
    expect(validateAudioDuration(0)).toMatch(/empty/i);
    expect(validateAudioDuration(Number.NaN)).toMatch(/empty/i);
    expect(validateAudioDuration(30 * 60 + 1)).toBe(audioDurationLimitMessage());
    expect(validateAudioDuration(30 * 60 + 1)).toContain('longer than 30 minutes');
  });

  it('formats hour limits too', () => {
    expect(audioDurationLimitMessage(3600)).toContain('longer than 1 hour');
    expect(audioDurationLimitMessage(7200)).toContain('longer than 2 hours');
  });

  it('rejects oversized files before decoding', () => {
    expect(audioFileSizeError(1024)).toBeNull();
    expect(audioFileSizeError(101 * 1024 * 1024)).toBe(
      'That audio file is larger than 100 MB. Trim or compress it first.',
    );
    expect(validateAudioFile({ name: 'long.mp3', type: 'audio/mpeg', size: 101 * 1024 * 1024 })).toEqual({
      ok: false,
      error: 'That audio file is larger than 100 MB. Trim or compress it first.',
    });
  });
});

describe('time parsing and trim validation', () => {
  it('parses and formats seconds', () => {
    expect(parseTimeInput('12.5')).toBe(12.5);
    expect(parseTimeInput('.5')).toBe(0.5);
    expect(parseTimeInput('')).toBeNull();
    expect(parseTimeInput('abc')).toBeNull();
    expect(editableDuration(10.039)).toBe(10.03);
    expect(formatSecondsInput(10.039)).toBe('10.03');
    expect(formatSecondsInput(3)).toBe('3');
    expect(formatClock(65)).toBe('1:05');
    expect(formatClock(3661)).toBe('1:01:01');
  });

  it('validates zero-based, ordered ranges within the duration', () => {
    expect(resolveTrimRange('1', '5', 10)).toEqual({ ok: true, start: 1, end: 5 });
    expect(resolveTrimRange('0', '10', 10)).toEqual({ ok: true, start: 0, end: 10 });
    expect(resolveTrimRange('0', '10.001', 10).ok).toBe(false);
    expect(resolveTrimRange('-1', '5', 10).ok).toBe(false);
    expect(resolveTrimRange('5', '5', 10).ok).toBe(false);
    expect(resolveTrimRange('6', '5', 10).ok).toBe(false);
    expect(resolveTrimRange('10', '10', 10).ok).toBe(false);
    expect(resolveTrimRange('', '5', 10).ok).toBe(false);
    expect(resolveTrimRange('0', '5', 0).ok).toBe(false);
  });
});

describe('format naming and support', () => {
  it('replaces the extension for each output format', () => {
    expect(audioOutputName('voice memo.m4a', 'wav')).toBe('voice memo.wav');
    expect(audioOutputName('song.mp3', 'mp3')).toBe('song.mp3');
    expect(audioOutputName('song.mp3', 'ogg')).toBe('song.ogg');
    expect(audioOutputName('song.mp3', 'flac')).toBe('song.flac');
    expect(audioOutputName('noext', 'wav')).toBe('noext.wav');
  });

  it('exposes extensions, MIME types and codecs', () => {
    expect(AUDIO_FORMATS.wav).toMatchObject({ extension: 'wav', mime: 'audio/wav', codec: null });
    expect(AUDIO_FORMATS.mp3).toMatchObject({ extension: 'mp3', mime: 'audio/mpeg', codec: 'mp3' });
    expect(AUDIO_FORMATS.ogg).toMatchObject({ extension: 'ogg', mime: 'audio/ogg', codec: 'opus' });
    expect(AUDIO_FORMATS.flac).toMatchObject({ extension: 'flac', mime: 'audio/flac', codec: 'flac' });
  });

  it('treats WAV as always available and other formats as capability-gated', () => {
    expect(isAudioFormatAvailable('wav', {})).toBe(true);
    expect(isAudioFormatAvailable('mp3', {})).toBe(false);
    expect(isAudioFormatAvailable('mp3', { mp3: true })).toBe(true);
    expect(isAudioFormatAvailable('ogg', { ogg: false })).toBe(false);
    expect(isAudioFormatAvailable('flac', { flac: true })).toBe(true);
  });

  it('formats channels and sample rates', () => {
    expect(channelLabel(1)).toBe('Mono');
    expect(channelLabel(2)).toBe('Stereo');
    expect(channelLabel(6)).toBe('6 channels');
    expect(channelLabel(0)).toBe('—');
    expect(formatSampleRate(44100)).toBe('44.1 kHz');
    expect(formatSampleRate(48000)).toBe('48 kHz');
    expect(formatSampleRate(0)).toBe('—');
  });
});

describe('trimToSampleRange', () => {
  it('converts seconds to sample indices and clamps to the buffer', () => {
    expect(trimToSampleRange(1, 2.5, 1000, 10000)).toEqual({ startSample: 1000, endSample: 2500 });
    expect(trimToSampleRange(-1, 50, 1000, 10000)).toEqual({ startSample: 0, endSample: 10000 });
    expect(trimToSampleRange(2, 1, 1000, 10000)).toEqual({ startSample: 2000, endSample: 2000 });
    expect(trimToSampleRange(0, Number.NaN, 1000, 5000)).toEqual({ startSample: 0, endSample: 5000 });
  });
});

describe('encodeWav', () => {
  it('writes a valid mono 16-bit PCM header and samples', () => {
    const samples = new Float32Array([0, 1, -1, 0.5]);
    const buffer = encodeWav([samples], 8000);
    const view = new DataView(buffer);

    expect(buffer.byteLength).toBe(44 + 4 * 2);
    expect(ascii(view, 0, 4)).toBe('RIFF');
    expect(view.getUint32(4, true)).toBe(36 + 8);
    expect(ascii(view, 8, 4)).toBe('WAVE');
    expect(ascii(view, 12, 4)).toBe('fmt ');
    expect(view.getUint32(16, true)).toBe(16);
    expect(view.getUint16(20, true)).toBe(1);
    expect(view.getUint16(22, true)).toBe(1);
    expect(view.getUint32(24, true)).toBe(8000);
    expect(view.getUint32(28, true)).toBe(16000);
    expect(view.getUint16(32, true)).toBe(2);
    expect(view.getUint16(34, true)).toBe(16);
    expect(ascii(view, 36, 4)).toBe('data');
    expect(view.getUint32(40, true)).toBe(8);

    expect(view.getInt16(44, true)).toBe(0);
    expect(view.getInt16(46, true)).toBe(32767);
    expect(view.getInt16(48, true)).toBe(-32768);
    expect(view.getInt16(50, true)).toBe(16384);
  });

  it('interleaves stereo samples and writes the correct block align', () => {
    const left = new Float32Array([0.25, -0.5]);
    const right = new Float32Array([-0.25, 0.5]);
    const buffer = encodeWav([left, right], 44100);
    const view = new DataView(buffer);

    expect(view.getUint16(22, true)).toBe(2);
    expect(view.getUint32(28, true)).toBe(44100 * 4);
    expect(view.getUint16(32, true)).toBe(4);
    expect(view.getUint32(40, true)).toBe(2 * 2 * 2);
    expect(view.getInt16(44, true)).toBe(Math.round(0.25 * 0x7fff));
    expect(view.getInt16(46, true)).toBe(Math.round(-0.25 * 0x8000));
    expect(view.getInt16(48, true)).toBe(Math.round(-0.5 * 0x8000));
    expect(view.getInt16(50, true)).toBe(Math.round(0.5 * 0x7fff));
  });

  it('slices a sample range and clamps out-of-range values', () => {
    const samples = new Float32Array([9, 0.5, -0.5, 9]);
    const buffer = encodeWav([samples], 1000, 1, 3);
    const view = new DataView(buffer);
    expect(view.getUint32(40, true)).toBe(2 * 2);
    expect(view.getInt16(44, true)).toBe(Math.round(0.5 * 0x7fff));
    expect(view.getInt16(46, true)).toBe(Math.round(-0.5 * 0x8000));
  });

  it('clamps sample index bounds and rejects invalid inputs', () => {
    const mono = new Float32Array([1, 0.5]);
    const clamped = new DataView(encodeWav([mono], 1000, -5, 99));
    expect(clamped.getUint32(40, true)).toBe(4);
    const empty = new DataView(encodeWav([mono], 1000, 5, 9));
    expect(empty.getUint32(40, true)).toBe(0);
    expect(() => encodeWav([], 44100)).toThrow();
    expect(() => encodeWav([mono], 0)).toThrow();
  });
});

describe('downsamplePeaks', () => {
  it('picks the largest absolute sample in each bucket across channels', () => {
    const left = new Float32Array([0.25, -0.5, 0.125, 0.25]);
    const right = new Float32Array([0.5, 0.125, -0.75, 0.125]);
    expect(downsamplePeaks([left, right], 2)).toEqual([0.5, 0.75]);
    expect(downsamplePeaks([left, right], 4)).toEqual([0.5, 0.5, 0.75, 0.25]);
  });

  it('returns zeroed buckets for silence or empty input and handles bad bucket counts', () => {
    expect(downsamplePeaks([new Float32Array([0, 0, 0, 0])], 2)).toEqual([0, 0]);
    expect(downsamplePeaks([new Float32Array([])], 3)).toEqual([0, 0, 0]);
    expect(downsamplePeaks([], 2)).toEqual([0, 0]);
    expect(downsamplePeaks([new Float32Array([0.5])], 0)).toEqual([]);
    expect(downsamplePeaks([new Float32Array([0.5])], -2)).toEqual([]);
  });

  it('clamps peaks to one and produces the requested bucket count', () => {
    const loud = new Float32Array([2, -3, 0.5, 0.5, 0.5, 0.5]);
    const peaks = downsamplePeaks([loud], 3);
    expect(peaks).toHaveLength(3);
    expect(peaks.every((peak) => peak >= 0 && peak <= 1)).toBe(true);
    expect(peaks[0]).toBe(1);
  });
});
