import { describe, expect, it } from 'vitest';
import { jsonToTypescript, sanitizeRootName } from './logic';

describe('json-to-typescript logic', () => {
  it('generates interfaces for nested objects and arrays of objects', () => {
    const result = jsonToTypescript(
      '{"name":"OneApp","meta":{"private":true,"version":1},"tools":[{"slug":"a","enabled":true}]}',
    );
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.rootName).toBe('Root');
    expect(result.output).toContain('interface Root {');
    expect(result.output).toContain('meta: Meta;');
    expect(result.output).toContain('tools: Tool[];');
    expect(result.output).toContain('interface Meta {');
    expect(result.output).toContain('private: boolean;');
    expect(result.output).toContain('interface Tool {');
    expect(result.output).toContain('slug: string;');
  });

  it('handles consistent and mixed arrays of objects', () => {
    const consistent = jsonToTypescript('{"items":[{"id":1},{"id":2}]}');
    expect(consistent.ok).toBe(true);
    if (consistent.ok) expect(consistent.output).toContain('id: number;');

    const mixed = jsonToTypescript('{"items":[{"id":1},{"id":2,"label":"two"}]}');
    expect(mixed.ok).toBe(true);
    if (mixed.ok) {
      expect(mixed.output).toContain('id: number;');
      expect(mixed.output).toContain('label?: string;');
    }
  });

  it('handles arrays of primitives and empty objects', () => {
    const primitives = jsonToTypescript('{"tags":["a","b"],"scores":[1,2,3]}');
    expect(primitives.ok).toBe(true);
    if (primitives.ok) {
      expect(primitives.output).toContain('tags: string[];');
      expect(primitives.output).toContain('scores: number[];');
    }

    const empty = jsonToTypescript('{}');
    expect(empty.ok).toBe(true);
    if (empty.ok) expect(empty.output).toBe('interface Root {\n}');
  });

  it('supports a custom root name and sanitizes invalid characters', () => {
    expect(sanitizeRootName('user profile')).toBe('UserProfile');
    expect(sanitizeRootName('my-api response')).toBe('MyApiResponse');
    expect(sanitizeRootName('  ')).toBe('Root');
    expect(sanitizeRootName('123')).toBe('Root');
    expect(sanitizeRootName('!!!')).toBe('Root');

    const named = jsonToTypescript('{"id":1}', { rootName: 'api response' });
    expect(named.ok).toBe(true);
    if (!named.ok) return;
    expect(named.rootName).toBe('ApiResponse');
    expect(named.output).toContain('interface ApiResponse {');
  });

  it('supports type aliases', () => {
    const result = jsonToTypescript('{"id":1,"tags":["a"]}', { rootName: 'Item', useTypeAlias: true });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.output).toContain('type Item = {');
    expect(result.output).not.toContain('interface Item');
  });

  it('accepts a top-level array of objects', () => {
    const result = jsonToTypescript('[{"id":1},{"id":2,"name":"two"}]', { rootName: 'Row' });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.output).toContain('interface Row {');
    expect(result.output).toContain('name?: string;');
  });

  it('reports parse errors with line and column', () => {
    const result = jsonToTypescript('{\n  "a": 1,\n  "b": oops\n}');
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.line).toBe(3);
    expect(result.column).toBeGreaterThan(1);
    expect(result.error.length).toBeGreaterThan(0);
  });

  it('rejects empty input and unsupported top-level values cleanly', () => {
    expect(jsonToTypescript('   ')).toEqual({ ok: false, error: 'Paste or type some JSON first.' });

    for (const input of ['42', '"text"', 'null', '[1,2]', '[]']) {
      const result = jsonToTypescript(input);
      expect(result.ok).toBe(false);
      if (!result.ok) expect(result.error).toContain('JSON object or an array of objects');
    }
  });
});
