import { describe, expect, it } from 'vitest';
import { decodeHtmlEntities, encodeHtmlEntities, ENTITY_COUNT, transformEntities } from './logic';

describe('HTML entities', () => {
  it('encodes the five dangerous characters', () => {
    expect(encodeHtmlEntities('<a href="x">Tom & Jerry\'s</a>')).toBe('&lt;a href=&quot;x&quot;&gt;Tom &amp; Jerry&#39;s&lt;/a&gt;');
  });

  it('decodes named and numeric entities', () => {
    expect(decodeHtmlEntities('&lt;b&gt; &amp; &copy; &hellip; &#65; &#x1F680;')).toBe('<b> & © … A 🚀');
    expect(decodeHtmlEntities('&nbsp;')).toBe('\u00a0');
    expect(decodeHtmlEntities('&unknown; &#999999999;')).toBe('&unknown; &#999999999;');
  });

  it('rejects malformed numeric entities and surrogate code points', () => {
    expect(decodeHtmlEntities('&#12a;')).toBe('&#12a;');
    expect(decodeHtmlEntities('&#xD800; &#55296; &#xDFFF;')).toBe('&#xD800; &#55296; &#xDFFF;');
    expect(decodeHtmlEntities('&#x110000;')).toBe('&#x110000;');
    expect(decodeHtmlEntities('&#X41; &#65;')).toBe('A A');
  });

  it('round-trips and dispatches by mode', () => {
    const input = '<p>“Hello” & goodbye</p>';
    expect(decodeHtmlEntities(encodeHtmlEntities(input))).toBe(input);
    expect(transformEntities('&amp;', 'decode')).toBe('&');
    expect(transformEntities('&', 'encode')).toBe('&amp;');
    expect(ENTITY_COUNT).toBeGreaterThan(30);
  });
});
