import { describe, expect, it } from 'vitest';
import { generateGradient, gradientDeclaration, normalizeStops, type GradientStop } from './logic';

const stops: GradientStop[] = [
  { id: 'a', color: '#ff0000', position: 0 },
  { id: 'b', color: '#0000ff', position: 100 },
  { id: 'c', color: 'nope', position: 50 },
];

describe('gradient generator', () => {
  it('builds linear and radial gradients', () => {
    expect(generateGradient('linear', 90, stops)).toBe('linear-gradient(90deg, #ff0000 0%, #0000ff 100%)');
    expect(generateGradient('radial', 0, stops)).toBe('radial-gradient(circle, #ff0000 0%, #0000ff 100%)');
    expect(gradientDeclaration('linear-gradient(red, blue)')).toBe('background: linear-gradient(red, blue);');
  });

  it('sorts stops, drops invalid colours and clamps positions', () => {
    expect(normalizeStops([
      { id: '1', color: '#fff', position: 120 },
      { id: '2', color: '#000', position: -5 },
    ]).map((stop) => stop.position)).toEqual([0, 100]);
    expect(generateGradient('linear', -90, stops)).toContain('270deg');
  });

  it('needs at least two valid stops', () => {
    expect(generateGradient('linear', 0, [])).toBe('');
    expect(generateGradient('linear', 0, [stops[0]!])).toBe('');
    expect(gradientDeclaration('')).toBe('');
  });
});
