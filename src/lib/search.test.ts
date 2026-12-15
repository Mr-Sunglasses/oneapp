import { describe, expect, it } from 'vitest';
import { tools } from '@/tools/registry';
import type { ToolMeta } from '@/tools/_types';
import { analyzePasted, buildPrefillHref, searchTools } from './search';

describe('paste anything classifier', () => {
  it('recognises links and suggests the QR generator first', () => {
    const result = analyzePasted('https://example.com/a?b=1');
    expect(result.kind).toBe('url');
    expect(result.suggestions[0]).toBe('qr-code-generator');
    expect(result.confidence).toBe(1);
  });

  it('checks JWTs before base64/JSON heuristics', () => {
    const jwt = 'eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxMjM0NTY3ODkwIn0.signature';
    expect(analyzePasted(jwt).kind).toBe('jwt');
    expect(analyzePasted(jwt).suggestions).toContain('jwt-decoder');
  });

  it('recognises valid JSON, timestamps, colours and base64', () => {
    expect(analyzePasted('{"a":1}').kind).toBe('json');
    expect(analyzePasted('[1,2,3]').kind).toBe('json');
    expect(analyzePasted('{not json').kind).toBe('text');
    expect(analyzePasted('1700000000').kind).toBe('timestamp');
    expect(analyzePasted('1700000000000').kind).toBe('timestamp');
    expect(analyzePasted('12345').kind).toBe('text');
    expect(analyzePasted('#ff8800').kind).toBe('color');
    expect(analyzePasted('aGVsbG8gd29ybGQ=').kind).toBe('base64');
    expect(analyzePasted('').confidence).toBe(0);
  });
});

describe('searchTools', () => {
  it('finds tools by name, keyword and category', () => {
    expect(searchTools(tools, 'qr')[0]?.slug).toMatch(/^qr-/);
    expect(searchTools(tools, 'sha256').map((tool) => tool.slug)).toContain('hash-generator');
    expect(searchTools(tools, 'timestamp').map((tool) => tool.slug)).toContain('unix-timestamp-converter');
    expect(searchTools(tools, 'security').map((tool) => tool.category)).toContain('security');
  });

  it('ranks an exact name highest and returns nothing for gibberish', () => {
    expect(searchTools(tools, 'word counter')[0]?.slug).toBe('word-counter');
    expect(searchTools(tools, 'zzzxqk')).toEqual([]);
  });

  it('boosts a pasted URL to the QR generator', () => {
    const results = searchTools(tools, 'https://example.com');
    expect(results.length).toBeGreaterThan(0);
    expect(results[0]?.slug).toBe('qr-code-generator');
  });

  it('respects the result limit and handles empty queries', () => {
    expect(searchTools(tools, '', 5)).toHaveLength(5);
    expect(searchTools(tools, '   ', 3)).toHaveLength(3);
    expect(searchTools(tools, '!!!')).toEqual([]);
  });

  it('normalises accents and supports non-Latin queries', () => {
    const unicodeTool: ToolMeta = {
      slug: 'unicode-tool',
      name: 'Über café 工具',
      description: 'A tool with accents and non-Latin characters.',
      category: 'text',
      keywords: ['unicode', 'accents'],
      icon: tools[0]!.icon,
      runtime: 'client',
      status: 'stable',
    };
    expect(searchTools([unicodeTool], 'uber cafe')[0]?.slug).toBe('unicode-tool');
    expect(searchTools([unicodeTool], '工具')[0]?.slug).toBe('unicode-tool');
  });
});

describe('buildPrefillHref', () => {
  it('encodes content into the URL hash only, never the query string', () => {
    const href = buildPrefillHref('qr-code-generator', 'https://example.com/?a=1&b=ü');
    expect(href.startsWith('/t/qr-code-generator#i=')).toBe(true);
    expect(href).not.toContain('?');
    const encoded = href.split('#i=')[1]!;
    expect(encoded).toMatch(/^[A-Za-z0-9_-]+$/);
    const binary = atob(encoded.replace(/-/g, '+').replace(/_/g, '/'));
    const bytes = Uint8Array.from(binary, (char) => char.charCodeAt(0));
    expect(new TextDecoder().decode(bytes)).toBe('https://example.com/?a=1&b=ü');
  });
});
