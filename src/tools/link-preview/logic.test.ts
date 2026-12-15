import { describe, expect, it } from 'vitest';
import {
  decodeHtmlBody,
  decodeHtmlEntities,
  describeFetchError,
  formatLinkPreviewSummary,
  isHtmlContentType,
  parseContentType,
  parseHtmlAttributes,
  parseLinkPreview,
  resolvePreviewUrl,
  validateHttpUrl,
  TITLE_MAX_LENGTH,
  type LinkPreviewResponse,
} from './logic';

describe('link-preview logic', () => {
  it('accepts absolute http(s) URLs and rejects unsafe input', () => {
    const valid = validateHttpUrl(' https://example.com/a ');
    expect(valid.ok).toBe(true);
    if (valid.ok) expect(valid.url.href).toBe('https://example.com/a');
    expect(validateHttpUrl('example.com').ok).toBe(false);
    expect(validateHttpUrl('file:///etc/passwd').ok).toBe(false);
    expect(validateHttpUrl('https://user:pass@example.com').ok).toBe(false);
    expect(validateHttpUrl(`https://example.com/${'a'.repeat(2048)}`).ok).toBe(false);
  });

  it('parses content types and recognises HTML', () => {
    expect(parseContentType('text/html; charset=UTF-8')).toEqual({ mime: 'text/html', charset: 'utf-8' });
    expect(parseContentType('application/xhtml+xml;charset="iso-8859-1"')).toEqual({
      mime: 'application/xhtml+xml',
      charset: 'iso-8859-1',
    });
    expect(parseContentType(undefined)).toEqual({ mime: '' });
    expect(isHtmlContentType('text/html; charset=utf-8')).toBe(true);
    expect(isHtmlContentType('application/xhtml+xml')).toBe(true);
    expect(isHtmlContentType('image/png')).toBe(false);
    expect(isHtmlContentType(undefined)).toBe(false);
  });

  it('decodes entities in one pass', () => {
    expect(decodeHtmlEntities('Tom &amp; Jerry&#39;s &quot;show&quot; &#x1F600; &unknown;')).toBe(
      'Tom & Jerry\'s "show" 😀 &unknown;',
    );
    expect(decodeHtmlEntities('a &amp;lt; b')).toBe('a &lt; b');
  });

  it('parses attributes with double quotes, single quotes and no quotes', () => {
    expect(parseHtmlAttributes(`<meta property="og:title" content='A "quote"' hidden>`)).toEqual({
      property: 'og:title',
      content: 'A "quote"',
      hidden: '',
    });
    expect(parseHtmlAttributes('<meta name=description content=/x.png>')).toEqual({
      name: 'description',
      content: '/x.png',
    });
  });

  it('extracts title, description, Open Graph, Twitter, canonical, icon and language', () => {
    const html = `<!doctype html>
<html lang="en-GB">
<head>
  <title>Tom &amp; Jerry&#39;s Page</title>
  <meta name="description" content="A &quot;fun&quot; page">
  <meta content="OG Title" property="og:title" />
  <meta property='og:description' content='OG description &amp; more'>
  <meta property="og:image" content="/images/preview.png">
  <meta property="og:site_name" content="Example Site">
  <meta property="og:type" content="website">
  <meta property="og:url" content="/canonical">
  <meta name="twitter:card" content="summary_large_image">
  <meta name="twitter:title" content="Twitter title">
  <meta name="twitter:image" content="//cdn.example.com/twitter.png">
  <link rel="canonical" href="/canonical">
  <link rel="shortcut icon" href="/favicon.ico">
</head>
<body></body>
</html>`;
    const preview = parseLinkPreview(html, 'https://example.com/blog/post');
    expect(preview.pageTitle).toBe("Tom & Jerry's Page");
    expect(preview.title).toBe('OG Title');
    expect(preview.description).toBe('OG description & more');
    expect(preview.siteName).toBe('Example Site');
    expect(preview.ogImage).toBe('https://example.com/images/preview.png');
    expect(preview.imageUrl).toBe('https://example.com/images/preview.png');
    expect(preview.ogUrl).toBe('https://example.com/canonical');
    expect(preview.canonicalUrl).toBe('https://example.com/canonical');
    expect(preview.twitterCard).toBe('summary_large_image');
    expect(preview.twitterTitle).toBe('Twitter title');
    expect(preview.twitterImage).toBe('https://cdn.example.com/twitter.png');
    expect(preview.faviconUrl).toBe('https://example.com/favicon.ico');
    expect(preview.lang).toBe('en-GB');
    expect(preview.ogType).toBe('website');
  });

  it('falls back from Open Graph to page meta and Twitter fields', () => {
    const pageOnly = parseLinkPreview(
      '<html><head><title>Page title</title><meta name="description" content="Page description"></head></html>',
      'https://example.com/',
    );
    expect(pageOnly.title).toBe('Page title');
    expect(pageOnly.description).toBe('Page description');
    expect(pageOnly.imageUrl).toBeUndefined();

    const twitterOnly = parseLinkPreview(
      '<html><head><meta name="twitter:title" content="Card title"><meta name="twitter:description" content="Card description"><meta name="twitter:image" content="https://img.example/card.png"></head></html>',
      'https://example.com/',
    );
    expect(twitterOnly.title).toBe('Card title');
    expect(twitterOnly.description).toBe('Card description');
    expect(twitterOnly.imageUrl).toBe('https://img.example/card.png');
  });

  it('tolerates missing titles and malformed or unquoted meta tags', () => {
    const preview = parseLinkPreview(
      '<html><head><meta name=description content=\'It&#8217;s fine\'><meta property=og:image content=/x.png><meta name="broken" content="unclosed</head>',
      'https://example.com/dir/page',
    );
    expect(preview.pageTitle).toBeUndefined();
    expect(preview.title).toBeUndefined();
    expect(preview.description).toBe('It’s fine');
    expect(preview.ogImage).toBe('https://example.com/x.png');
  });

  it('caps extracted text lengths', () => {
    const preview = parseLinkPreview(`<html><head><title>${'a'.repeat(500)}</title></head></html>`, 'https://example.com/');
    expect(preview.pageTitle).toHaveLength(TITLE_MAX_LENGTH);
  });

  it('preserves tag stripping and title extraction while staying linear on pathological HTML', () => {
    const unclosedTitle = parseLinkPreview(
      `<title>${'<'.repeat(200_000)}</title>`,
      'https://example.com/',
    );
    expect(unclosedTitle.pageTitle).toBe('<'.repeat(TITLE_MAX_LENGTH));

    const nestedTags = parseLinkPreview(
      '<html><head><title>Hello <b>world</b></title></head></html>',
      'https://example.com/',
    );
    expect(nestedTags.pageTitle).toBe('Hello world');

    const started = performance.now();
    parseLinkPreview(`<title>${'<'.repeat(200_000)}</title>`, 'https://example.com/');
    parseLinkPreview('<title>'.repeat(30_000), 'https://example.com/');
    expect(performance.now() - started).toBeLessThan(200);
  });

  it('resolves relative URLs but rejects non-http and credential URLs', () => {
    expect(resolvePreviewUrl('/a.png', 'https://example.com/dir/page')).toBe('https://example.com/a.png');
    expect(resolvePreviewUrl('a.png', 'https://example.com/dir/page')).toBe('https://example.com/dir/a.png');
    expect(resolvePreviewUrl('https://cdn.example/a.png', 'https://example.com/')).toBe('https://cdn.example/a.png');
    expect(resolvePreviewUrl('javascript:alert(1)', 'https://example.com/')).toBeUndefined();
    expect(resolvePreviewUrl('data:image/png;base64,abc', 'https://example.com/')).toBeUndefined();
    expect(resolvePreviewUrl('https://user:pass@example.com/a.png', 'https://example.com/')).toBeUndefined();
    expect(resolvePreviewUrl(undefined, 'https://example.com/')).toBeUndefined();
  });

  it('decodes UTF-8 and declared charsets', () => {
    expect(decodeHtmlBody(new TextEncoder().encode('<p>café</p>'), 'text/html; charset=utf-8')).toBe('<p>café</p>');
    expect(decodeHtmlBody(Uint8Array.from([0x63, 0x61, 0x66, 0xe9]), 'text/html; charset=iso-8859-1')).toBe('café');
    const sniffed = Uint8Array.from([
      0x3c, 0x6d, 0x65, 0x74, 0x61, 0x20, 0x63, 0x68, 0x61, 0x72, 0x73, 0x65, 0x74, 0x3d, 0x22, 0x69,
      0x73, 0x6f, 0x2d, 0x38, 0x38, 0x35, 0x39, 0x2d, 0x31, 0x22, 0x3e, 0xe9,
    ]);
    expect(decodeHtmlBody(sniffed)).toBe('<meta charset="iso-8859-1">é');
    expect(decodeHtmlBody(new TextEncoder().encode('ok'), 'text/html; charset=not-a-real-charset')).toBe('ok');
  });

  it('formats a copyable summary', () => {
    const response: LinkPreviewResponse = {
      requestedUrl: 'https://example.com/',
      finalUrl: 'https://www.example.com/',
      status: 200,
      elapsedMs: 50,
      fetchedBytes: 1234,
      contentType: 'text/html',
      charset: 'utf-8',
      title: 'Example',
      description: 'A description',
      siteName: 'Example Site',
      imageUrl: 'https://example.com/image.png',
      faviconUrl: 'https://example.com/favicon.ico',
      ogType: 'website',
      twitterCard: 'summary',
    };
    const text = formatLinkPreviewSummary(response);
    expect(text).toContain('Link preview for https://example.com/');
    expect(text).toContain('Title: Example');
    expect(text).toContain('Description: A description');
    expect(text).toContain('Image: https://example.com/image.png');
    expect(text).toContain('Twitter card: summary');
  });

  it('maps fetch errors to safe messages', () => {
    expect(describeFetchError('blocked-address')).toContain('blocked');
    expect(describeFetchError('too-large')).toContain('256 KB');
    expect(describeFetchError('internal-detail')).toBe('The preview failed. Check the URL and try again.');
  });
});
