import { describe, expect, it } from 'vitest';
import {
  addPoint,
  arrowHead,
  contrastText,
  drawShapes,
  fitWithin,
  isMeaningful,
  nextStepNumber,
  outputName,
  strokeWidth,
  unitFor,
  validateImageFile,
  type DrawContext,
  type Shape,
} from './logic';

function recorder() {
  const calls: string[] = [];
  const ctx = new Proxy({} as Record<string, unknown>, {
    get(target, prop: string) {
      if (prop in target) return target[prop];
      return (...args: unknown[]) => calls.push(`${prop}(${args.map((a) => (typeof a === 'number' ? Math.round(a) : a)).join(',')})`);
    },
    set(target, prop: string, value) {
      target[prop] = value;
      calls.push(`${prop}=${value}`);
      return true;
    },
  });
  return { ctx: ctx as unknown as DrawContext, calls };
}

describe('image markup geometry', () => {
  it('fits large images into the canvas limit, keeping aspect ratio', () => {
    expect(fitWithin(1000, 500, 16_777_216)).toEqual({ width: 1000, height: 500, scale: 1 });
    const big = fitWithin(8000, 6000, 16_777_216);
    expect(big.width * big.height).toBeLessThanOrEqual(16_777_216);
    expect(big.width / big.height).toBeCloseTo(4 / 3, 2);
    expect(fitWithin(4000, 2000, Infinity, 1600)).toMatchObject({ width: 1600, height: 800 });
    expect(fitWithin(0, 10, 100).width).toBe(0);
  });

  it('scales line width with image size', () => {
    expect(unitFor(500, 300)).toBe(1);
    expect(unitFor(4000, 3000)).toBe(8);
    expect(unitFor(100, 100)).toBe(1);
    expect(strokeWidth({ kind: 'pen', size: 'l' }, 2)).toBe(8);
    expect(strokeWidth({ kind: 'highlight', size: 's' }, 2)).toBe(10);
  });

  it('drops freehand points that are too close together', () => {
    let points = addPoint([], { x: 0, y: 0 });
    points = addPoint(points, { x: 0.5, y: 0.5 });
    points = addPoint(points, { x: 10, y: 0 });
    expect(points).toEqual([{ x: 0, y: 0 }, { x: 10, y: 0 }]);
  });

  it('points arrow heads back along the line', () => {
    const [left, right] = arrowHead({ x: 0, y: 0 }, { x: 100, y: 0 }, 20);
    expect(left.x).toBeLessThan(100);
    expect(right.x).toBeLessThan(100);
    expect(left.y).toBeCloseTo(-right.y);
  });

  it('ignores stray taps but keeps real marks', () => {
    expect(isMeaningful({ kind: 'arrow', color: '#000', size: 'm', from: { x: 0, y: 0 }, to: { x: 1, y: 1 } }, 2)).toBe(false);
    expect(isMeaningful({ kind: 'rect', color: '#000', size: 'm', from: { x: 0, y: 0 }, to: { x: 40, y: 30 } }, 2)).toBe(true);
    expect(isMeaningful({ kind: 'pen', color: '#000', size: 'm', points: [{ x: 0, y: 0 }] }, 1)).toBe(false);
    expect(isMeaningful({ kind: 'text', color: '#000', size: 'm', at: { x: 0, y: 0 }, text: '  ' }, 1)).toBe(false);
  });

  it('numbers steps after the highest existing one', () => {
    const shapes: Shape[] = [
      { kind: 'step', color: '#000', size: 'm', at: { x: 0, y: 0 }, number: 1 },
      { kind: 'step', color: '#000', size: 'm', at: { x: 0, y: 0 }, number: 4 },
    ];
    expect(nextStepNumber(shapes)).toBe(5);
    expect(nextStepNumber([])).toBe(1);
  });

  it('picks readable text colours', () => {
    expect(contrastText('#facc15')).toBe('#111827');
    expect(contrastText('#2563eb')).toBe('#ffffff');
    expect(contrastText('#ffffff')).toBe('#111827');
  });
});

describe('image markup drawing', () => {
  it('draws each shape kind with save/restore balance', () => {
    const { ctx, calls } = recorder();
    const shapes: Shape[] = [
      { kind: 'pen', color: '#e11d48', size: 'm', points: [{ x: 0, y: 0 }, { x: 10, y: 10 }] },
      { kind: 'highlight', color: '#facc15', size: 'm', points: [{ x: 0, y: 0 }, { x: 10, y: 0 }] },
      { kind: 'arrow', color: '#2563eb', size: 'm', from: { x: 0, y: 0 }, to: { x: 100, y: 0 } },
      { kind: 'rect', color: '#16a34a', size: 's', from: { x: 50, y: 40 }, to: { x: 10, y: 10 } },
      { kind: 'ellipse', color: '#16a34a', size: 's', from: { x: 0, y: 0 }, to: { x: 20, y: 10 } },
      { kind: 'step', color: '#e11d48', size: 'm', at: { x: 30, y: 30 }, number: 3 },
      { kind: 'text', color: '#ffffff', size: 'l', at: { x: 5, y: 5 }, text: 'Click here' },
    ];
    drawShapes(ctx, shapes, 1);
    expect(calls.filter((c) => c.startsWith('save(')).length).toBe(7);
    expect(calls.filter((c) => c.startsWith('restore(')).length).toBe(7);
    expect(calls).toContain('strokeRect(10,10,40,30)');
    expect(calls).toContain('globalAlpha=0.35');
    expect(calls).toContain('fillText(3,30,30)');
    expect(calls).toContain('fillText(Click here,5,5)');
    expect(calls).toContain('strokeText(Click here,5,5)');
    expect(calls.some((c) => c.startsWith('ellipse(10,5,10,5'))).toBe(true);
  });

  it('validates files and names the output', () => {
    expect(validateImageFile({ name: 'a.pdf', type: 'application/pdf', size: 10 }).ok).toBe(false);
    expect(validateImageFile({ name: 'a.png', type: 'image/png', size: 0 }).ok).toBe(false);
    expect(validateImageFile({ name: 'a.png', type: 'image/png', size: 10 }).ok).toBe(true);
    expect(outputName('Screenshot 2026-12-20.png', 'png')).toBe('Screenshot 2026-12-20-marked-up.png');
    expect(outputName('photo.HEIC', 'jpeg')).toBe('photo-marked-up.jpg');
  });
});
