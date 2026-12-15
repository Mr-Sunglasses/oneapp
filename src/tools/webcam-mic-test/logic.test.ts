import { describe, expect, it } from 'vitest';
import {
  amplitudeToDb,
  buildDeviceOptions,
  computeAudioLevel,
  computePeak,
  computeRms,
  dbToPercent,
  describeDeviceError,
  errorName,
  formatFrameRate,
  formatResolution,
  formatVideoTrackInfo,
  isSignalDetected,
  LEVEL_FLOOR_DB,
  MIN_DB,
  SIGNAL_THRESHOLD_PERCENT,
  stopMediaStream,
} from './logic';

describe('audio level math', () => {
  it('computes RMS and peak from sample arrays', () => {
    expect(computeRms([])).toBe(0);
    expect(computePeak([])).toBe(0);
    expect(computeRms([0, 0, 0, 0])).toBe(0);
    expect(computeRms([1, -1, 1, -1])).toBe(1);
    expect(computeRms([0.5, 0.5, 0.5, 0.5])).toBeCloseTo(0.5, 6);
    expect(computeRms([0.5, -0.5, 0.5, -0.5])).toBeCloseTo(0.5, 6);
    expect(computeRms([0.3, -0.4, 0.1])).toBeCloseTo(Math.sqrt((0.09 + 0.16 + 0.01) / 3), 6);
    expect(computePeak([0.1, -0.75, 0.3])).toBe(0.75);
    expect(computePeak([2, -3])).toBe(1);
  });

  it('ignores non-finite sample values', () => {
    expect(computeRms([Number.NaN, 0.5, Number.POSITIVE_INFINITY])).toBeCloseTo(0.5, 6);
    expect(computePeak([Number.NaN, -0.25])).toBe(0.25);
    expect(computeRms([Number.NaN])).toBe(0);
  });

  it('converts amplitudes to decibels with a floor', () => {
    expect(amplitudeToDb(0)).toBe(MIN_DB);
    expect(amplitudeToDb(1)).toBe(0);
    expect(amplitudeToDb(-1)).toBe(0);
    expect(amplitudeToDb(0.5)).toBeCloseTo(-6.0206, 3);
    expect(amplitudeToDb(0.1)).toBeCloseTo(-20, 6);
    expect(amplitudeToDb(0.001)).toBeCloseTo(-60, 6);
    expect(amplitudeToDb(Number.NaN)).toBe(MIN_DB);
  });

  it('maps decibels to a 0-100 percentage', () => {
    expect(LEVEL_FLOOR_DB).toBe(-60);
    expect(dbToPercent(-60)).toBe(0);
    expect(dbToPercent(-90)).toBe(0);
    expect(dbToPercent(-30)).toBe(50);
    expect(dbToPercent(-45)).toBe(25);
    expect(dbToPercent(0)).toBe(100);
    expect(dbToPercent(6)).toBe(100);
    expect(dbToPercent(Number.NEGATIVE_INFINITY)).toBe(0);
    expect(dbToPercent(Number.NaN)).toBe(0);
    expect(dbToPercent(-20, -40)).toBe(50);
  });

  it('classifies signal detection above the threshold', () => {
    expect(isSignalDetected(SIGNAL_THRESHOLD_PERCENT)).toBe(true);
    expect(isSignalDetected(SIGNAL_THRESHOLD_PERCENT - 0.1)).toBe(false);
    expect(isSignalDetected(100)).toBe(true);
    expect(isSignalDetected(Number.NaN)).toBe(false);
    expect(isSignalDetected(20, 25)).toBe(false);
  });

  it('summarises a complete audio level readout', () => {
    const silent = computeAudioLevel([0, 0, 0, 0]);
    expect(silent.rms).toBe(0);
    expect(silent.peak).toBe(0);
    expect(silent.db).toBe(MIN_DB);
    expect(silent.percent).toBe(0);
    expect(silent.signalDetected).toBe(false);

    const loud = computeAudioLevel([0.5, 0.5, 0.5, 0.5]);
    expect(loud.rms).toBeCloseTo(0.5, 6);
    expect(loud.peak).toBe(0.5);
    expect(loud.percent).toBeGreaterThan(80);
    expect(loud.signalDetected).toBe(true);

    const quiet = computeAudioLevel([0.001, -0.001, 0.001, -0.001]);
    expect(quiet.percent).toBe(0);
    expect(quiet.signalDetected).toBe(false);

    const custom = computeAudioLevel([0.5, 0.5], { floorDb: -30, thresholdPercent: 95 });
    expect(custom.percent).toBe(80);
    expect(custom.signalDetected).toBe(false);
  });
});

describe('device formatting', () => {
  const devices = [
    { deviceId: 'cam-a', kind: 'videoinput', label: 'FaceTime HD Camera' },
    { deviceId: 'mic-a', kind: 'audioinput', label: 'MacBook Pro Microphone' },
    { deviceId: 'cam-b', kind: 'videoinput', label: '   ' },
    { deviceId: 'mic-b', kind: 'audioinput', label: '' },
    { deviceId: '', kind: 'videoinput', label: 'No id' },
    { deviceId: 'cam-c', kind: 'videoinput', label: 'USB Camera' },
  ];

  it('filters by kind, trims labels and falls back to numbered names', () => {
    expect(buildDeviceOptions(devices, 'videoinput')).toEqual([
      { value: 'cam-a', label: 'FaceTime HD Camera' },
      { value: 'cam-b', label: 'Camera 2' },
      { value: 'cam-c', label: 'USB Camera' },
    ]);
    expect(buildDeviceOptions(devices, 'audioinput')).toEqual([
      { value: 'mic-a', label: 'MacBook Pro Microphone' },
      { value: 'mic-b', label: 'Microphone 2' },
    ]);
    expect(buildDeviceOptions([], 'videoinput')).toEqual([]);
  });

  it('formats resolution, frame rate and track summary', () => {
    expect(formatResolution({ width: 1280, height: 720 })).toBe('1280 × 720');
    expect(formatResolution({ width: 1920.4, height: 1080 })).toBe('1920 × 1080');
    expect(formatResolution({})).toBe('Resolution unavailable');
    expect(formatResolution({ width: 0, height: 720 })).toBe('Resolution unavailable');

    expect(formatFrameRate(30)).toBe('30 fps');
    expect(formatFrameRate(29.94)).toBe('29.9 fps');
    expect(formatFrameRate(29.97)).toBe('30 fps');
    expect(formatFrameRate(undefined)).toBe('Frame rate unavailable');
    expect(formatFrameRate(0)).toBe('Frame rate unavailable');

    expect(formatVideoTrackInfo({ width: 1280, height: 720, frameRate: 30 })).toBe('1280 × 720 · 30 fps');
    expect(formatVideoTrackInfo({ width: 640, height: 480 })).toBe('640 × 480');
    expect(formatVideoTrackInfo({})).toBe('Stream details unavailable');
  });
});

describe('device errors and stream cleanup', () => {
  it('maps permission, missing and busy errors', () => {
    expect(errorName({ name: 'NotAllowedError' })).toBe('NotAllowedError');
    expect(errorName(undefined)).toBeUndefined();
    expect(describeDeviceError('NotAllowedError', 'camera')).toMatch(/Camera permission was denied/);
    expect(describeDeviceError('NotAllowedError', 'microphone')).toMatch(/Microphone permission was denied/);
    expect(describeDeviceError('NotFoundError', 'camera')).toMatch(/No camera/i);
    expect(describeDeviceError('DevicesNotFoundError', 'microphone')).toMatch(/No microphone/i);
    expect(describeDeviceError('NotReadableError', 'microphone')).toMatch(/busy or unavailable/);
    expect(describeDeviceError('OverconstrainedError', 'camera')).toMatch(/selected camera/i);
    expect(describeDeviceError('Whatever', 'camera')).toMatch(/Could not start the camera/);
  });

  it('stops every track on a stream and tolerates missing streams', () => {
    const stopped: string[] = [];
    const stream = {
      getTracks: () => [
        { stop: () => stopped.push('video') },
        { stop: () => stopped.push('audio') },
      ],
    };
    stopMediaStream(stream);
    expect(stopped).toEqual(['video', 'audio']);
    expect(() => stopMediaStream(null)).not.toThrow();
    expect(() => stopMediaStream(undefined)).not.toThrow();
  });
});
