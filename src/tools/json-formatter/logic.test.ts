import { describe, expect, it } from 'vitest';
import { formatJson, MAX_JSON_DEPTH, minifyJson, parseJson } from './logic';

describe('JSON formatter logic', () => {
  it('pretty-prints with 2 or 4 spaces', () => {
    const two = formatJson('{"b":1,"a":[true,null]}', { indent: 2, sortKeys: false });
    expect(two.ok).toBe(true);
    if (!two.ok) return;
    expect(two.output).toBe('{\n  "b": 1,\n  "a": [\n    true,\n    null\n  ]\n}');
    expect(two.lines).toBe(7);
    expect(two.bytes).toBeGreaterThan(20);

    const four = formatJson('{"a":1}', { indent: 4, sortKeys: false });
    expect(four.ok && four.output).toBe('{\n    "a": 1\n}');
  });

  it('sorts object keys recursively but leaves arrays in order', () => {
    const result = formatJson('{"z":{"b":1,"a":2},"a":[{"y":1,"x":2}]}', { indent: 2, sortKeys: true });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(Object.keys(JSON.parse(result.output) as object)).toEqual(['a', 'z']);
    expect(result.output.indexOf('"a": 2')).toBeLessThan(result.output.indexOf('"b": 1'));
    expect(result.output.indexOf('"x": 2')).toBeLessThan(result.output.indexOf('"y": 1'));
  });

  it('preserves __proto__ keys while sorting', () => {
    const result = formatJson('{"__proto__":{"x":1},"b":2,"a":1}', { indent: 2, sortKeys: true });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    const keys = Object.keys(result.value as Record<string, unknown>);
    expect(keys).toContain('__proto__');
    expect(keys.indexOf('a')).toBeLessThan(keys.indexOf('b'));
    expect(result.output).toContain('"__proto__": {');
    expect(result.output).toContain('"x": 1');
    const parsed = JSON.parse(result.output) as Record<string, unknown>;
    expect(Object.prototype.hasOwnProperty.call(parsed, '__proto__')).toBe(true);
    expect(({} as { x?: number }).x).toBeUndefined();
  });

  it('minifies and keeps scalar values valid', () => {
    const result = minifyJson('{\n  "a": [1, 2, 3]\n}');
    expect(result.ok && result.output).toBe('{"a":[1,2,3]}');
    const scalar = formatJson('42');
    expect(scalar.ok && scalar.output).toBe('42');
  });

  it('reports useful line and column information', () => {
    const result = parseJson('{\n  "a": 1,\n  "b": oops\n}');
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.line).toBe(3);
    expect(result.column).toBeGreaterThan(1);
    expect(result.error.length).toBeGreaterThan(0);
    expect(result.tooDeep).toBeFalsy();
  });

  it('rejects empty input', () => {
    expect(formatJson('   ')).toEqual({ ok: false, error: 'Paste or type some JSON first.' });
  });

  it('rejects trailing commas and single quotes', () => {
    expect(parseJson('{"a": 1,}').ok).toBe(false);
    expect(parseJson("{'a': 1}").ok).toBe(false);
  });

  it('returns an error instead of overflowing on deeply nested JSON', () => {
    const deep = `${'['.repeat(MAX_JSON_DEPTH + 2)}1${']'.repeat(MAX_JSON_DEPTH + 2)}`;
    for (const result of [formatJson(deep), formatJson(deep, { indent: 2, sortKeys: true }), minifyJson(deep, true)]) {
      expect(result.ok).toBe(false);
      if (!result.ok) {
        expect(result.error).toContain('nested');
        expect(result.tooDeep).toBe(true);
      }
    }
    const extremelyDeep = `${'['.repeat(100000)}1${']'.repeat(100000)}`;
    const overflow = formatJson(extremelyDeep);
    expect(overflow.ok).toBe(false);
    if (!overflow.ok) {
      expect(overflow.error).toContain('nested');
      expect(overflow.tooDeep).toBe(true);
    }

    const shallow = formatJson(`${'['.repeat(20)}1${']'.repeat(20)}`);
    expect(shallow.ok).toBe(true);
  });
});
