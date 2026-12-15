import { describe, expect, it } from 'vitest';
import { transformUrl } from './logic';

describe('URL encoder and parser', () => {
  it('encodes and decodes components', () => {
    const encoded = transformUrl('hello world & café/?', 'encode');
    expect(encoded).toEqual({ ok: true, output: 'hello%20world%20%26%20caf%C3%A9%2F%3F' });
    if (!encoded.ok) return;
    expect(transformUrl(encoded.output, 'decode')).toEqual({ ok: true, output: 'hello world & café/?' });
  });

  it('preserves leading and trailing whitespace', () => {
    expect(transformUrl(' a ', 'encode')).toEqual({ ok: true, output: '%20a%20' });
    expect(transformUrl('%20a%20', 'decode')).toEqual({ ok: true, output: ' a ' });
    expect(transformUrl('   ', 'encode')).toEqual({ ok: true, output: '' });
  });

  it('encodes full URIs without escaping separators', () => {
    const result = transformUrl('https://example.com/a b?x=1', 'encode', false);
    expect(result.ok && result.output).toBe('https://example.com/a%20b?x=1');
  });

  it('parses URL parts and query parameters', () => {
    const result = transformUrl('https://user@example.com:8443/path/to?q=hello%20world&tag=a&tag=b#top', 'parse');
    expect(result.ok).toBe(true);
    if (!result.ok || !result.parts) return;
    expect(result.parts).toMatchObject({ protocol: 'https', hostname: 'example.com', port: '8443', pathname: '/path/to', hash: '#top', username: 'user' });
    expect(result.parts.params).toEqual([
      { key: 'q', value: 'hello world' },
      { key: 'tag', value: 'a' },
      { key: 'tag', value: 'b' },
    ]);
  });

  it('reports invalid input', () => {
    expect(transformUrl('%E0%A4%A', 'decode').ok).toBe(false);
    expect(transformUrl('not a url', 'parse').ok).toBe(false);
    expect(transformUrl('', 'parse')).toEqual({ ok: true, output: '' });
  });
});
