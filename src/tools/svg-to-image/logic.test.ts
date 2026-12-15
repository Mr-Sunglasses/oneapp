import { describe, expect, it } from 'vitest';
import {
  clampQuality,
  computeOutputSize,
  formatDimensions,
  hasExternalReferences,
  LARGE_SVG_BYTES,
  MAX_OUTPUT_DIMENSION,
  MAX_OUTPUT_PIXELS,
  MAX_SVG_BYTES,
  normalizeHexColor,
  parseSvgIntrinsicSize,
  resolveBackground,
  SVG_OUTPUT_FORMAT_LIST,
  SVG_OUTPUT_FORMATS,
  svgOutputFilename,
  validateSvgText,
} from './logic';

describe('svg-to-image logic', () => {
  it('lists PNG and JPEG output formats', () => {
    expect(SVG_OUTPUT_FORMAT_LIST.map((format) => format.id)).toEqual(['png', 'jpeg']);
    expect(SVG_OUTPUT_FORMATS.png).toMatchObject({ mime: 'image/png', extension: 'png', lossy: false });
    expect(SVG_OUTPUT_FORMATS.jpeg).toMatchObject({ mime: 'image/jpeg', extension: 'jpg', lossy: true });
  });

  it('reads dimensions from width/height, viewBox and defaults', () => {
    expect(parseSvgIntrinsicSize('<svg width="120" height="80" viewBox="0 0 60 40"></svg>')).toEqual({ width: 120, height: 80 });
    expect(parseSvgIntrinsicSize('<svg viewBox="0 0 60 40"></svg>')).toEqual({ width: 60, height: 40 });
    expect(parseSvgIntrinsicSize('<svg width="100%" height="100%" viewBox="0 0 60 40"></svg>')).toEqual({ width: 60, height: 40 });
    expect(parseSvgIntrinsicSize('<svg width="300" viewBox="0 0 60 40"></svg>')).toEqual({ width: 300, height: 200 });
    expect(parseSvgIntrinsicSize('<svg height="200" viewBox="0 0 60 40"></svg>')).toEqual({ width: 300, height: 200 });
    expect(parseSvgIntrinsicSize('<svg></svg>')).toEqual({ width: 300, height: 150 });
    expect(parseSvgIntrinsicSize('<svg viewBox="bad"></svg>')).toEqual({ width: 300, height: 150 });
    expect(parseSvgIntrinsicSize('<svg width="0" height="-2" viewBox="-10 -10 50 25"></svg>')).toEqual({ width: 50, height: 25 });
  });

  it('computes output dimensions while keeping the aspect ratio', () => {
    expect(computeOutputSize({ width: 100, height: 50 }, { width: 200 })).toMatchObject({
      width: 200,
      height: 100,
      scale: 1,
      capped: false,
    });
    expect(computeOutputSize({ width: 100, height: 50 }, { height: 200 })).toMatchObject({ width: 400, height: 200 });
    expect(computeOutputSize({ width: 100, height: 50 }, { width: 300, height: 200 })).toMatchObject({
      width: 300,
      height: 150,
    });
    expect(computeOutputSize({ width: 100, height: 50 }, { width: 300, height: 200, maintainAspect: false })).toMatchObject({
      width: 300,
      height: 200,
    });
    expect(computeOutputSize({ width: 100, height: 50 }, {})).toMatchObject({ width: 100, height: 50, scale: 1 });
    expect(computeOutputSize({ width: 100, height: 50 }, { width: 0, height: -5 })).toMatchObject({ width: 100, height: 50 });
  });

  it('caps huge output at the dimension and pixel limits', () => {
    const dimensionCapped = computeOutputSize({ width: 20000, height: 1000 }, {});
    expect(dimensionCapped.capped).toBe(true);
    expect(dimensionCapped.cappedBy).toBe('dimension');
    expect(dimensionCapped.width).toBe(MAX_OUTPUT_DIMENSION);
    expect(dimensionCapped.height).toBeLessThanOrEqual(MAX_OUTPUT_DIMENSION);

    const pixelCapped = computeOutputSize({ width: 100000, height: 100000 }, {});
    expect(pixelCapped.capped).toBe(true);
    expect(pixelCapped.cappedBy).toBe('pixels');
    expect(pixelCapped.width).toBeLessThanOrEqual(MAX_OUTPUT_DIMENSION);
    expect(pixelCapped.height).toBeLessThanOrEqual(MAX_OUTPUT_DIMENSION);
    expect(pixelCapped.width * pixelCapped.height).toBeLessThanOrEqual(MAX_OUTPUT_PIXELS);
    expect(pixelCapped.width).toBeGreaterThan(1);
  });

  it('builds output filenames and clamps quality', () => {
    expect(svgOutputFilename('logo.svg', 'png')).toBe('logo.png');
    expect(svgOutputFilename('logo.SVG', 'jpeg')).toBe('logo.jpg');
    expect(svgOutputFilename('art', 'jpeg')).toBe('art.jpg');
    expect(svgOutputFilename('.svg', 'png')).toBe('image.png');
    expect(clampQuality(0)).toBe(1);
    expect(clampQuality(101)).toBe(100);
    expect(clampQuality(Number.NaN)).toBe(90);
    expect(formatDimensions(199.6, 100.2)).toBe('200 × 100 px');
  });

  it('resolves backgrounds per format', () => {
    expect(resolveBackground('png', true, '#123456')).toBeNull();
    expect(resolveBackground('png', false, '#123456')).toBe('#123456');
    expect(resolveBackground('jpeg', true, '#123456')).toBe('#123456');
    expect(resolveBackground('jpeg', false, '#abc')).toBe('#aabbcc');
    expect(resolveBackground('png', false, 'transparent')).toBe('#ffffff');
    expect(normalizeHexColor('#ABC')).toBe('#aabbcc');
  });

  it('validates SVG text, size and HTML mistakes', () => {
    expect(validateSvgText('<svg viewBox="0 0 10 10"></svg>')).toMatchObject({ ok: true });
    expect(validateSvgText('').ok).toBe(false);
    expect(validateSvgText('<html><body></body></html>').ok).toBe(false);
    expect(validateSvgText('<div>no svg</div>').ok).toBe(false);
    expect(validateSvgText(`<svg>${'x'.repeat(MAX_SVG_BYTES)}</svg>`).ok).toBe(false);
    const large = `<svg viewBox="0 0 1 1">${'x'.repeat(LARGE_SVG_BYTES)}</svg>`;
    const result = validateSvgText(large);
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.warning).toContain('large SVG');
  });

  it('detects external references without flagging local fragment ids', () => {
    expect(hasExternalReferences('<svg><image href="https://example.com/a.png"/></svg>')).toBe(true);
    expect(hasExternalReferences('<svg><image xlink:href="//cdn.example.com/a.png"/></svg>')).toBe(true);
    expect(hasExternalReferences('<svg><style>@import url("https://fonts.example/a.css");</style></svg>')).toBe(true);
    expect(hasExternalReferences('<svg><rect fill="url(#gradient)"/></svg>')).toBe(false);
    expect(hasExternalReferences('<svg><use href="#icon"/></svg>')).toBe(false);
    expect(hasExternalReferences('<svg xmlns="http://www.w3.org/2000/svg"></svg>')).toBe(false);
  });
});
