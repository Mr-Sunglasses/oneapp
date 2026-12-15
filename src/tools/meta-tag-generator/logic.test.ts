import { describe, expect, it } from 'vitest';
import { DEFAULT_META, escapeAttribute, generateMetaTags } from './logic';

describe('meta tag generator', () => {
  it('generates search, Open Graph and Twitter tags', () => {
    const output = generateMetaTags({ ...DEFAULT_META, twitterHandle: 'oneapp' });
    expect(output).toContain('<title>OneApp — essentials toolbox</title>');
    expect(output).toContain('<meta name="description" content="A self-hosted, mobile-first toolbox of everyday tools.">');
    expect(output).toContain('<link rel="canonical" href="https://tools.example.com">');
    expect(output).toContain('<meta property="og:title" content="OneApp — essentials toolbox">');
    expect(output).toContain('<meta property="og:type" content="website">');
    expect(output).toContain('<meta name="twitter:card" content="summary_large_image">');
    expect(output).toContain('<meta name="twitter:site" content="@oneapp">');
  });

  it('omits empty optional tags and switches card type without an image', () => {
    const output = generateMetaTags({ ...DEFAULT_META, image: '', twitterHandle: '@x', description: '', siteName: '', noIndex: true });
    expect(output).not.toContain('og:image');
    expect(output).not.toContain('name="description"');
    expect(output).toContain('name="twitter:card" content="summary"');
    expect(output).toContain('content="noindex, nofollow"');
    expect(output).toContain('content="@x"');
  });

  it('escapes attribute values against breaking out of tags', () => {
    expect(escapeAttribute('a" onload="x"><script>')).toBe('a&quot; onload=&quot;x&quot;&gt;&lt;script&gt;');
    const output = generateMetaTags({ ...DEFAULT_META, title: 'A "quoted" <title>' });
    expect(output).toContain('content="A &quot;quoted&quot; &lt;title&gt;"');
    expect(output.match(/<title>/g)).toHaveLength(1);
  });
});
