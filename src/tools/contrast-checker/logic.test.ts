import { describe, expect, it } from 'vitest';
import { checkContrast, formatRatio } from './logic';

describe('contrast checker', () => {
  it('reports black on white as full contrast', () => {
    const result = checkContrast('#000000', '#ffffff');
    expect(result.ok).toBe(true);
    expect(result.ratio).toBeCloseTo(21, 2);
    expect(result.grades?.every((grade) => grade.pass)).toBe(true);
    expect(formatRatio(result.ratio!)).toBe('21.00:1');
  });

  it('fails grades for low contrast', () => {
    const result = checkContrast('#777777', '#ffffff');
    expect(result.ratio).toBeLessThan(4.5);
    expect(result.grades?.find((grade) => grade.label.startsWith('AA normal'))?.pass).toBe(false);
  });

  it('composites semi-transparent foreground over the background', () => {
    const half = checkContrast('rgba(0, 0, 0, 0.5)', '#ffffff');
    expect(half.ok).toBe(true);
    expect(half.ratio).toBeCloseTo(3.95, 2);
    const transparent = checkContrast('rgba(0, 0, 0, 0)', '#ffffff');
    expect(transparent.ratio).toBeCloseTo(1, 5);
    expect(checkContrast('rgba(255, 255, 255, 0.5)', '#000000').ratio).toBeCloseTo(5.32, 2);
  });

  it('validates both colours', () => {
    expect(checkContrast('nope', '#fff')).toEqual({ ok: false, error: 'Foreground colour is not valid.' });
    expect(checkContrast('#fff', 'nope')).toEqual({ ok: false, error: 'Background colour is not valid.' });
  });
});
