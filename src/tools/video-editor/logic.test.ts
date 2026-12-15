import { describe, expect, it } from 'vitest';
import {
  editableDuration,
  formatClock,
  formatSecondsInput,
  gifDimensions,
  gifFramePlan,
  gifFrameTimestamps,
  MAX_GIF_FRAMES,
  MAX_GIF_WIDTH,
  outputName,
  parseTimeInput,
  resolveTrimRange,
  validateVideoFile,
  VIDEO_OUTPUT_FORMATS,
} from './logic';

describe('validateVideoFile', () => {
  it('accepts common video types and extensions', () => {
    expect(validateVideoFile({ name: 'clip.mp4', type: 'video/mp4', size: 1024 })).toEqual({ ok: true });
    expect(validateVideoFile({ name: 'clip.mkv', type: 'application/octet-stream', size: 1024 })).toEqual({ ok: true });
    expect(validateVideoFile({ name: 'clip.mov', type: '', size: 1024 })).toEqual({ ok: true });
    expect(validateVideoFile({ name: 'clip.webm', type: 'video/webm', size: 1024 })).toEqual({ ok: true });
  });

  it('rejects non-video files, empty files and oversized files', () => {
    expect(validateVideoFile({ name: 'photo.png', type: 'image/png', size: 1024 })).toMatchObject({ ok: false });
    expect(validateVideoFile({ name: 'notes.txt', type: 'text/plain', size: 12 })).toMatchObject({ ok: false });
    expect(validateVideoFile({ name: 'empty.mp4', type: 'video/mp4', size: 0 })).toMatchObject({ ok: false });
    expect(validateVideoFile({ name: 'huge.mp4', type: 'video/mp4', size: 600 * 1024 * 1024 })).toMatchObject({ ok: false });
  });

  it('warns about large videos but still accepts them', () => {
    const result = validateVideoFile({ name: 'long.mp4', type: 'video/mp4', size: 120 * 1024 * 1024 });
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.warning).toMatch(/large video/i);
  });
});

describe('time parsing and formatting', () => {
  it('parses decimal seconds and rejects junk', () => {
    expect(parseTimeInput('12.5')).toBe(12.5);
    expect(parseTimeInput(' 0 ')).toBe(0);
    expect(parseTimeInput('.25')).toBe(0.25);
    expect(parseTimeInput('-1')).toBe(-1);
    expect(parseTimeInput('')).toBeNull();
    expect(parseTimeInput('1:23')).toBeNull();
    expect(parseTimeInput('abc')).toBeNull();
    expect(parseTimeInput('1e3')).toBeNull();
  });

  it('floors editable durations and input strings to avoid exceeding the clip', () => {
    expect(editableDuration(10.039)).toBe(10.03);
    expect(editableDuration(12)).toBe(12);
    expect(editableDuration(0)).toBe(0);
    expect(formatSecondsInput(10.039)).toBe('10.03');
    expect(formatSecondsInput(2.5)).toBe('2.5');
    expect(formatSecondsInput(-3)).toBe('0');
  });

  it('formats clock times', () => {
    expect(formatClock(0)).toBe('0:00');
    expect(formatClock(5.9)).toBe('0:05');
    expect(formatClock(65)).toBe('1:05');
    expect(formatClock(3661)).toBe('1:01:01');
    expect(formatClock(Number.NaN)).toBe('0:00');
    expect(formatClock(-1)).toBe('0:00');
  });
});

describe('resolveTrimRange', () => {
  const duration = 30;

  it('accepts a valid range including the exact clip end', () => {
    expect(resolveTrimRange('2.5', '10', duration)).toEqual({ ok: true, start: 2.5, end: 10 });
    expect(resolveTrimRange('0', '30', duration)).toEqual({ ok: true, start: 0, end: 30 });
  });

  it('rejects invalid numbers, negatives and ordering problems', () => {
    expect(resolveTrimRange('', '10', duration)).toMatchObject({ ok: false });
    expect(resolveTrimRange('0', 'abc', duration)).toMatchObject({ ok: false });
    expect(resolveTrimRange('-1', '10', duration)).toMatchObject({ ok: false });
    expect(resolveTrimRange('10', '10', duration)).toMatchObject({ ok: false });
    expect(resolveTrimRange('12', '5', duration)).toMatchObject({ ok: false });
    expect(resolveTrimRange('30', '30', duration)).toMatchObject({ ok: false });
    expect(resolveTrimRange('0', '31', duration)).toMatchObject({ ok: false });
    expect(resolveTrimRange('0', '10', 0)).toMatchObject({ ok: false });
  });

  it('allows a tiny floating-point tolerance at the end', () => {
    const result = resolveTrimRange('0', '30.0000004', duration);
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.end).toBe(30);
  });
});

describe('outputName', () => {
  it('uses the right extension for each action and replaces the old one', () => {
    expect(outputName('holiday.clip.mp4', 'video', 'mp4')).toBe('holiday.clip.mp4');
    expect(outputName('clip.mov', 'video', 'webm')).toBe('clip.webm');
    expect(outputName('clip.mov', 'audio', 'mp4')).toBe('clip.wav');
    expect(outputName('clip.mov', 'gif', 'mp4')).toBe('clip.gif');
    expect(outputName('noextension', 'gif', 'webm')).toBe('noextension.gif');
    expect(outputName('.hidden', 'video', 'mp4')).toBe('video.mp4');
  });

  it('exposes matching MIME types for the container formats', () => {
    expect(VIDEO_OUTPUT_FORMATS.mp4.mime).toBe('video/mp4');
    expect(VIDEO_OUTPUT_FORMATS.webm.mime).toBe('video/webm');
  });
});

describe('gif dimensions', () => {
  it('scales down to the max width while preserving aspect ratio', () => {
    expect(gifDimensions(1920, 1080)).toEqual({ width: 480, height: 270 });
    expect(gifDimensions(1280, 720)).toEqual({ width: 480, height: 270 });
    expect(gifDimensions(640, 480)).toEqual({ width: 480, height: 360 });
    expect(gifDimensions(320, 240)).toEqual({ width: 320, height: 240 });
    expect(gifDimensions(1080, 1920)).toEqual({ width: 480, height: 853 });
    expect(gifDimensions(1920, 1080, 240)).toEqual({ width: 240, height: 135 });
  });

  it('falls back safely for invalid dimensions', () => {
    expect(gifDimensions(0, 100)).toEqual({ width: 1, height: 1 });
    expect(gifDimensions(Number.NaN, 100)).toEqual({ width: 1, height: 1 });
  });

  it('never exceeds the width cap', () => {
    const dims = gifDimensions(4000, 3000);
    expect(dims.width).toBe(MAX_GIF_WIDTH);
    expect(dims.height).toBe(360);
  });
});

describe('gif frame plan', () => {
  it('computes frame count and delay for each fps option', () => {
    expect(gifFramePlan(0, 2, 5)).toEqual({ ok: true, duration: 2, frameCount: 10, delayMs: 200 });
    expect(gifFramePlan(1, 4, 10)).toEqual({ ok: true, duration: 3, frameCount: 30, delayMs: 100 });
    expect(gifFramePlan(0, 10, 15)).toEqual({ ok: true, duration: 10, frameCount: 150, delayMs: 67 });
  });

  it('always produces at least one frame for very short clips', () => {
    const plan = gifFramePlan(0, 0.05, 10);
    expect(plan).toMatchObject({ ok: true, frameCount: 1, delayMs: 100 });
  });

  it('rejects clips longer than the GIF duration limit', () => {
    const plan = gifFramePlan(0, 10.5, 10);
    expect(plan.ok).toBe(false);
    if (!plan.ok) expect(plan.error).toMatch(/10 seconds/i);
  });

  it('rejects plans with too many frames', () => {
    const plan = gifFramePlan(0, 10, 20);
    expect(plan.ok).toBe(false);
    if (!plan.ok) expect(plan.error).toMatch(new RegExp(String(MAX_GIF_FRAMES)));
  });

  it('rejects invalid ranges and frame rates', () => {
    expect(gifFramePlan(5, 5, 10).ok).toBe(false);
    expect(gifFramePlan(6, 5, 10).ok).toBe(false);
    expect(gifFramePlan(0, 2, 0).ok).toBe(false);
    expect(gifFramePlan(-1, 2, 10).ok).toBe(false);
  });

  it('builds timestamps inside the trim range', () => {
    const timestamps = gifFrameTimestamps(10, 5, 10);
    expect(timestamps).toEqual([10, 10.1, 10.2, 10.3, 10.4]);
    expect(gifFrameTimestamps(0, 0, 10)).toEqual([]);
    expect(gifFrameTimestamps(0, 200, 10)).toHaveLength(MAX_GIF_FRAMES);
    expect(gifFrameTimestamps(0, 5, 0)).toEqual([]);
  });
});
