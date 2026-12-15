import { describe, expect, it } from 'vitest';
import {
  baseMimeType,
  chooseVoiceMimeType,
  createRecordingClock,
  describeVoiceError,
  errorName,
  extensionForMime,
  formatElapsed,
  formatRecordingSize,
  formatTimestamp,
  pauseRecordingClock,
  recordingElapsed,
  recordingFilename,
  resumeRecordingClock,
  startRecordingClock,
  stopRecordingClock,
  VOICE_MIME_CANDIDATES,
  voiceRecordingFilename,
} from './logic';

describe('voice recorder MIME selection', () => {
  it('picks the first supported MIME type in priority order', () => {
    expect(chooseVoiceMimeType(() => true)).toBe(VOICE_MIME_CANDIDATES[0]);
    expect(chooseVoiceMimeType((type) => type === 'audio/mp4')).toBe('audio/mp4');
    expect(chooseVoiceMimeType((type) => type === 'audio/webm')).toBe('audio/webm');
    expect(chooseVoiceMimeType((type) => type === 'audio/ogg;codecs=opus')).toBe('audio/ogg;codecs=opus');
    expect(chooseVoiceMimeType(() => false)).toBeNull();
  });

  it('strips codec parameters before comparing base MIME types', () => {
    expect(baseMimeType('audio/webm;codecs=opus')).toBe('audio/webm');
    expect(baseMimeType('  AUDIO/MP4 ; codecs=mp4a.40.2 ')).toBe('audio/mp4');
    expect(baseMimeType('')).toBe('');
  });
});

describe('voice recorder file names', () => {
  it('maps MIME types to file extensions', () => {
    expect(extensionForMime('audio/webm;codecs=opus')).toBe('webm');
    expect(extensionForMime('audio/webm')).toBe('webm');
    expect(extensionForMime('audio/mp4')).toBe('m4a');
    expect(extensionForMime('audio/x-m4a')).toBe('m4a');
    expect(extensionForMime('audio/ogg;codecs=opus')).toBe('ogg');
    expect(extensionForMime('audio/wav')).toBe('wav');
    expect(extensionForMime('audio/mpeg')).toBe('mp3');
    expect(extensionForMime('')).toBe('webm');
    expect(extensionForMime('audio/unknown')).toBe('webm');
  });

  it('formats local timestamps deterministically', () => {
    const date = new Date(2026, 0, 5, 9, 7, 3);
    expect(formatTimestamp(date)).toBe('20260105-090703');
    expect(formatTimestamp(new Date(Number.NaN))).toBe('recording');
  });

  it('builds a dated recording filename with a matching extension', () => {
    const date = new Date(2026, 11, 15, 14, 30, 9);
    expect(recordingFilename('clip', 'audio/mp4', date)).toBe('clip-20261215-143009.m4a');
    expect(voiceRecordingFilename('audio/webm;codecs=opus', date)).toBe('voice-recording-20261215-143009.webm');
    expect(voiceRecordingFilename('audio/mp4', date)).toBe('voice-recording-20261215-143009.m4a');
    expect(voiceRecordingFilename('audio/ogg;codecs=opus', new Date(Number.NaN))).toBe('voice-recording.ogg');
  });
});

describe('voice recorder duration formatting', () => {
  it('formats elapsed time as MM:SS and HH:MM:SS', () => {
    expect(formatElapsed(0)).toBe('00:00');
    expect(formatElapsed(-100)).toBe('00:00');
    expect(formatElapsed(Number.NaN)).toBe('00:00');
    expect(formatElapsed(999)).toBe('00:00');
    expect(formatElapsed(1000)).toBe('00:01');
    expect(formatElapsed(59_999)).toBe('00:59');
    expect(formatElapsed(60_000)).toBe('01:00');
    expect(formatElapsed(3_599_000)).toBe('59:59');
    expect(formatElapsed(3_600_000)).toBe('01:00:00');
    expect(formatElapsed(3_661_000)).toBe('01:01:01');
  });

  it('formats recording sizes', () => {
    expect(formatRecordingSize(0)).toBe('0 B');
    expect(formatRecordingSize(1536)).toBe('1.5 KB');
    expect(formatRecordingSize(5 * 1024 * 1024)).toBe('5.0 MB');
    expect(formatRecordingSize(-1)).toBe('—');
  });
});

describe('voice recorder clock state transitions', () => {
  it('tracks elapsed time across start, pause, resume and stop', () => {
    let clock = createRecordingClock();
    expect(recordingElapsed(clock, 1000)).toBe(0);

    clock = startRecordingClock(clock, 1000);
    expect(clock.running).toBe(true);
    expect(recordingElapsed(clock, 2500)).toBe(1500);

    clock = pauseRecordingClock(clock, 4000);
    expect(clock.running).toBe(false);
    expect(clock.accumulatedMs).toBe(3000);
    expect(recordingElapsed(clock, 9000)).toBe(3000);

    clock = resumeRecordingClock(clock, 10_000);
    expect(clock.running).toBe(true);
    expect(recordingElapsed(clock, 11_200)).toBe(4200);

    clock = stopRecordingClock(clock, 12_000);
    expect(clock.running).toBe(false);
    expect(clock.accumulatedMs).toBe(5000);
    expect(recordingElapsed(clock, 99_000)).toBe(5000);
  });

  it('ignores clock transitions that do not apply', () => {
    const idle = createRecordingClock();
    expect(pauseRecordingClock(idle, 500)).toBe(idle);
    expect(resumeRecordingClock(idle, 500).running).toBe(true);

    const running = startRecordingClock(idle, 100);
    expect(startRecordingClock(running, 200)).toBe(running);
    expect(resumeRecordingClock(running, 200)).toBe(running);
    expect(recordingElapsed(running, Number.NaN)).toBe(0);
  });
});

describe('voice recorder errors', () => {
  it('reads error names from DOMException-like objects', () => {
    expect(errorName({ name: 'NotAllowedError' })).toBe('NotAllowedError');
    expect(errorName(new Error('boom'))).toBe('Error');
    expect(errorName('nope')).toBeUndefined();
    expect(errorName(null)).toBeUndefined();
  });

  it('maps permission and device errors to friendly messages', () => {
    expect(describeVoiceError('NotAllowedError')).toMatch(/permission was denied/i);
    expect(describeVoiceError('NotFoundError')).toMatch(/No microphone/i);
    expect(describeVoiceError('NotReadableError')).toMatch(/busy or unavailable/i);
    expect(describeVoiceError('AbortError')).toMatch(/cancelled/i);
    expect(describeVoiceError('SomethingElse')).toMatch(/Could not start/i);
  });
});
