import { describe, expect, it } from 'vitest';
import {
  baseMimeType,
  chooseScreenMimeType,
  createRecordingClock,
  describeScreenError,
  errorName,
  extensionForMime,
  formatElapsed,
  formatRecordingSize,
  formatTimestamp,
  pauseRecordingClock,
  recordingElapsed,
  recordingFilename,
  resumeRecordingClock,
  SCREEN_MIME_CANDIDATES,
  screenRecordingFilename,
  screenSupportStatus,
  shouldRetryScreenVideoOnly,
  startRecordingClock,
  stopRecordingClock,
} from './logic';

describe('screen recorder MIME selection', () => {
  it('picks the first supported video MIME type in priority order', () => {
    expect(chooseScreenMimeType(() => true)).toBe(SCREEN_MIME_CANDIDATES[0]);
    expect(chooseScreenMimeType((type) => type === 'video/webm')).toBe('video/webm');
    expect(chooseScreenMimeType((type) => type === 'video/webm;codecs=vp8')).toBe('video/webm;codecs=vp8');
    expect(chooseScreenMimeType((type) => type === 'video/mp4')).toBe('video/mp4');
    expect(chooseScreenMimeType(() => false)).toBeNull();
  });

  it('maps MIME types to file extensions', () => {
    expect(baseMimeType('video/webm;codecs=vp9')).toBe('video/webm');
    expect(extensionForMime('video/webm;codecs=vp9')).toBe('webm');
    expect(extensionForMime('video/webm;codecs=vp8')).toBe('webm');
    expect(extensionForMime('video/webm')).toBe('webm');
    expect(extensionForMime('video/mp4')).toBe('mp4');
    expect(extensionForMime('video/mp4;codecs=avc1')).toBe('mp4');
    expect(extensionForMime('')).toBe('webm');
  });

  it('builds dated screen recording file names', () => {
    const date = new Date(2026, 11, 15, 14, 30, 9);
    expect(formatTimestamp(date)).toBe('20261215-143009');
    expect(screenRecordingFilename('video/webm;codecs=vp9', date)).toBe('screen-recording-20261215-143009.webm');
    expect(screenRecordingFilename('video/mp4', date)).toBe('screen-recording-20261215-143009.mp4');
    expect(recordingFilename('clip', 'video/mp4', new Date(Number.NaN))).toBe('clip.mp4');
  });
});

describe('screen recorder duration and size', () => {
  it('formats elapsed time', () => {
    expect(formatElapsed(0)).toBe('00:00');
    expect(formatElapsed(1500)).toBe('00:01');
    expect(formatElapsed(60_000)).toBe('01:00');
    expect(formatElapsed(3_600_000)).toBe('01:00:00');
    expect(formatElapsed(-10)).toBe('00:00');
    expect(formatElapsed(Number.NaN)).toBe('00:00');
  });

  it('formats file sizes', () => {
    expect(formatRecordingSize(0)).toBe('0 B');
    expect(formatRecordingSize(2048)).toBe('2.0 KB');
    expect(formatRecordingSize(Number.NaN)).toBe('—');
  });
});

describe('screen recorder clock', () => {
  it('excludes paused time from elapsed duration', () => {
    let clock = createRecordingClock();
    clock = startRecordingClock(clock, 1000);
    expect(recordingElapsed(clock, 3000)).toBe(2000);
    clock = pauseRecordingClock(clock, 4000);
    expect(recordingElapsed(clock, 10_000)).toBe(3000);
    clock = resumeRecordingClock(clock, 10_000);
    expect(recordingElapsed(clock, 12_500)).toBe(5500);
    clock = stopRecordingClock(clock, 13_000);
    expect(clock.accumulatedMs).toBe(6000);
    expect(recordingElapsed(clock, 20_000)).toBe(6000);
  });

  it('ignores no-op transitions', () => {
    const idle = createRecordingClock();
    expect(pauseRecordingClock(idle, 100)).toBe(idle);
    const running = startRecordingClock(idle, 100);
    expect(startRecordingClock(running, 200)).toBe(running);
    expect(resumeRecordingClock(running, 200)).toBe(running);
  });
});

describe('screen recorder support and errors', () => {
  it('classifies support in priority order', () => {
    const base = { mounted: true, secureContext: true, isDesktop: true, hasDisplayMedia: true, hasMediaRecorder: true };
    expect(screenSupportStatus({ ...base, mounted: false })).toBe('checking');
    expect(screenSupportStatus({ ...base, isDesktop: false })).toBe('desktop-only');
    expect(screenSupportStatus({ ...base, secureContext: false })).toBe('insecure');
    expect(screenSupportStatus({ ...base, hasDisplayMedia: false })).toBe('unsupported');
    expect(screenSupportStatus({ ...base, hasMediaRecorder: false })).toBe('unsupported');
    expect(screenSupportStatus(base)).toBe('ready');
  });

  it('knows when to retry screen capture without audio', () => {
    expect(shouldRetryScreenVideoOnly('OverconstrainedError')).toBe(true);
    expect(shouldRetryScreenVideoOnly('TypeError')).toBe(true);
    expect(shouldRetryScreenVideoOnly('NotSupportedError')).toBe(true);
    expect(shouldRetryScreenVideoOnly('NotAllowedError')).toBe(false);
    expect(shouldRetryScreenVideoOnly('AbortError')).toBe(false);
    expect(shouldRetryScreenVideoOnly(undefined)).toBe(false);
  });

  it('maps screen capture failures to friendly messages', () => {
    expect(errorName({ name: 'NotAllowedError' })).toBe('NotAllowedError');
    expect(describeScreenError('NotAllowedError')).toMatch(/cancelled/i);
    expect(describeScreenError('AbortError')).toMatch(/cancelled/i);
    expect(describeScreenError('NotFoundError')).toMatch(/No screen or window/i);
    expect(describeScreenError('NotReadableError')).toMatch(/could not be captured/i);
    expect(describeScreenError('NotSupportedError')).toMatch(/does not support/i);
    expect(describeScreenError('Unknown')).toMatch(/Could not start/i);
  });
});
