export const MAX_URL_LENGTH = 2048;
export const MAX_PREVIEW_URL_LENGTH = 2048;
export const TITLE_MAX_LENGTH = 300;
export const DESCRIPTION_MAX_LENGTH = 500;
export const SITE_NAME_MAX_LENGTH = 200;

export type UrlValidation = { ok: true; url: URL } | { ok: false; error: string };

/** Strict absolute http(s) URL validation shared by the form and the server. */
export function validateHttpUrl(input: string): UrlValidation {
  const raw = input.trim();
  if (!raw) return { ok: false, error: 'Enter a URL, for example https://example.com.' };
  if (raw.length > MAX_URL_LENGTH) {
    return { ok: false, error: `URLs must be ${MAX_URL_LENGTH} characters or fewer.` };
  }
  if (/[\u0000-\u001f\u007f]/.test(raw)) {
    return { ok: false, error: 'The URL contains characters that are not allowed.' };
  }
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    return { ok: false, error: 'That does not look like a valid URL. Include http:// or https://.' };
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') {
    return { ok: false, error: 'Only http:// and https:// URLs are supported.' };
  }
  if (!url.hostname) {
    return { ok: false, error: 'The URL needs a host name.' };
  }
  if (url.username || url.password) {
    return { ok: false, error: 'URLs with a username or password are not allowed.' };
  }
  return { ok: true, url };
}

export type ParsedContentType = { mime: string; charset?: string };

export function parseContentType(header: string | undefined): ParsedContentType {
  const parts = (header ?? '').split(';');
  const mime = (parts[0] ?? '')
    .replace(/[\u0000-\u001f\u007f]/g, '')
    .trim()
    .toLowerCase()
    .slice(0, 120);
  let charset: string | undefined;
  for (const part of parts.slice(1)) {
    const equals = part.indexOf('=');
    if (equals === -1) continue;
    const key = part.slice(0, equals).trim().toLowerCase();
    if (key !== 'charset') continue;
    const value = part
      .slice(equals + 1)
      .replace(/[\u0000-\u001f\u007f]/g, '')
      .trim()
      .replace(/^["']|["']$/g, '')
      .toLowerCase();
    if (value) charset = value.slice(0, 40);
  }
  return { mime, ...(charset ? { charset } : {}) };
}

export function isHtmlContentType(contentType: string | undefined): boolean {
  const { mime } = parseContentType(contentType);
  return mime === 'text/html' || mime === 'application/xhtml+xml';
}

function sniffMetaCharset(bytes: Uint8Array): string | undefined {
  const head = new TextDecoder('latin1').decode(bytes.subarray(0, 4096));
  const match = /<meta[^>]+charset\s*=\s*["']?\s*([a-zA-Z0-9._:-]+)/i.exec(head);
  const charset = match?.[1]?.toLowerCase();
  return charset && charset.length <= 40 ? charset : undefined;
}

/**
 * Decode an HTML body as UTF-8 by default. Uses the Content-Type charset when
 * present, then a simple meta charset sniff, then falls back to UTF-8.
 */
export function decodeHtmlBody(body: Uint8Array, contentType?: string): string {
  const headerCharset = parseContentType(contentType).charset;
  const charset = headerCharset || sniffMetaCharset(body) || 'utf-8';
  try {
    return new TextDecoder(charset).decode(body);
  } catch {
    return new TextDecoder('utf-8').decode(body);
  }
}

const NAMED_ENTITIES: Record<string, string> = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
  nbsp: ' ',
  ndash: '–',
  mdash: '—',
  hellip: '…',
  copy: '©',
  reg: '®',
  trade: '™',
  lsquo: '‘',
  rsquo: '’',
  ldquo: '“',
  rdquo: '”',
  middot: '·',
  laquo: '«',
  raquo: '»',
  bull: '•',
  times: '×',
  divide: '÷',
  euro: '€',
  pound: '£',
  yen: '¥',
  cent: '¢',
  deg: '°',
  sect: '§',
  para: '¶',
  eacute: 'é',
  egrave: 'è',
  uuml: 'ü',
  ouml: 'ö',
  auml: 'ä',
};

/** Decode common named and numeric HTML entities in one pass. */
export function decodeHtmlEntities(value: string): string {
  return value.replace(/&(#x[0-9a-fA-F]+|#\d+|[a-zA-Z][a-zA-Z0-9]+);/g, (match, body: string) => {
    if (body.startsWith('#')) {
      const hex = body[1] === 'x' || body[1] === 'X';
      const code = Number.parseInt(hex ? body.slice(2) : body.slice(1), hex ? 16 : 10);
      if (Number.isFinite(code) && code > 0 && code <= 0x10ffff && !(code >= 0xd800 && code <= 0xdfff)) {
        try {
          return String.fromCodePoint(code);
        } catch {
          return match;
        }
      }
      return match;
    }
    return NAMED_ENTITIES[body.toLowerCase()] ?? match;
  });
}

/** Replace `<...>` runs with spaces in linear time, even for unclosed `<`. */
function stripTags(value: string): string {
  const parts: string[] = [];
  let index = 0;
  while (index < value.length) {
    const open = value.indexOf('<', index);
    if (open === -1) {
      parts.push(value.slice(index));
      break;
    }
    const close = value.indexOf('>', open + 1);
    if (close === -1) {
      parts.push(value.slice(index));
      break;
    }
    if (open > index) parts.push(value.slice(index, open));
    parts.push(' ');
    index = close + 1;
  }
  return parts.join('');
}

function cleanText(raw: string | undefined, maxLength: number): string | undefined {
  if (!raw) return undefined;
  const cleaned = stripTags(decodeHtmlEntities(raw))
    .replace(/\s+/g, ' ')
    .trim();
  if (!cleaned) return undefined;
  const capped = cleaned.slice(0, maxLength).trim();
  return capped || undefined;
}

function asciiLower(code: number): number {
  return code >= 65 && code <= 90 ? code + 32 : code;
}

function isAsciiWordChar(code: number): boolean {
  return (
    (code >= 48 && code <= 57) ||
    (code >= 65 && code <= 90) ||
    (code >= 97 && code <= 122) ||
    code === 95
  );
}

/** ASCII case-insensitive indexOf without allocating a lowercased copy. */
function indexOfAsciiCaseInsensitive(haystack: string, needle: string, from: number): number {
  const needleLength = needle.length;
  const max = haystack.length - needleLength;
  for (let index = Math.max(0, from); index <= max; index += 1) {
    if (asciiLower(haystack.charCodeAt(index)) !== needle.charCodeAt(0)) continue;
    let offset = 1;
    while (
      offset < needleLength &&
      asciiLower(haystack.charCodeAt(index + offset)) === needle.charCodeAt(offset)
    ) {
      offset += 1;
    }
    if (offset === needleLength) return index;
  }
  return -1;
}

/** Extract the first `<title>` text in linear time, matching the original regex semantics. */
function extractTitle(html: string): string | undefined {
  let searchFrom = 0;
  for (;;) {
    const start = indexOfAsciiCaseInsensitive(html, '<title', searchFrom);
    if (start === -1) return undefined;
    const boundaryCode = html.charCodeAt(start + 6);
    if (Number.isNaN(boundaryCode) || !isAsciiWordChar(boundaryCode)) {
      const openEnd = html.indexOf('>', start + 6);
      if (openEnd === -1) return undefined;
      const closeStart = indexOfAsciiCaseInsensitive(html, '</title>', openEnd + 1);
      if (closeStart === -1) return undefined;
      return html.slice(openEnd + 1, closeStart);
    }
    searchFrom = start + 1;
  }
}

/** Find opening tags by name, respecting quoted attributes when locating `>`. */
function extractTags(html: string, name: string): string[] {
  const tags: string[] = [];
  const pattern = new RegExp(`<${name}\\b`, 'gi');
  let match: RegExpExecArray | null;
  while ((match = pattern.exec(html))) {
    if (tags.length >= 500) break;
    let index = match.index + match[0].length;
    let quote: string | null = null;
    for (; index < html.length; index += 1) {
      const char = html[index];
      if (quote) {
        if (char === quote) quote = null;
      } else if (char === '"' || char === "'") {
        quote = char;
      } else if (char === '>') {
        break;
      }
    }
    tags.push(html.slice(match.index, Math.min(index + 1, html.length)));
    pattern.lastIndex = Math.max(pattern.lastIndex, index + 1);
  }
  return tags;
}

export function parseHtmlAttributes(tag: string): Record<string, string> {
  const attrs: Record<string, string> = {};
  const body = tag
    .replace(/^<\s*[a-zA-Z][a-zA-Z0-9:-]*/, '')
    .replace(/\/?>\s*$/, '');
  const pattern = /([a-zA-Z_:][-a-zA-Z0-9_:.]*)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+)))?/g;
  let match: RegExpExecArray | null;
  while ((match = pattern.exec(body))) {
    const name = match[1]!.toLowerCase();
    const value = match[2] ?? match[3] ?? match[4] ?? '';
    if (!(name in attrs)) attrs[name] = value;
  }
  return attrs;
}

/** Resolve a possibly relative URL against the final page URL; http(s) only. */
export function resolvePreviewUrl(value: string | undefined, baseUrl: string): string | undefined {
  if (!value) return undefined;
  const decoded = decodeHtmlEntities(value).trim();
  if (!decoded) return undefined;
  let url: URL;
  try {
    url = new URL(decoded, baseUrl);
  } catch {
    return undefined;
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') return undefined;
  if (url.username || url.password) return undefined;
  const href = url.href;
  if (href.length > MAX_PREVIEW_URL_LENGTH) return undefined;
  return href;
}

export type ParsedLinkPreview = {
  /** `<title>` text. */
  pageTitle?: string;
  /** Best preview title: Open Graph, then page title, then Twitter. */
  title?: string;
  /** Best preview description: Open Graph, then meta description, then Twitter. */
  description?: string;
  siteName?: string;
  imageUrl?: string;
  faviconUrl?: string;
  canonicalUrl?: string;
  lang?: string;
  ogTitle?: string;
  ogDescription?: string;
  ogImage?: string;
  ogSiteName?: string;
  ogType?: string;
  ogUrl?: string;
  twitterCard?: string;
  twitterTitle?: string;
  twitterDescription?: string;
  twitterImage?: string;
};

export function parseLinkPreview(html: string, baseUrl: string): ParsedLinkPreview {
  const meta = new Map<string, string>();
  for (const tag of extractTags(html, 'meta')) {
    const attrs = parseHtmlAttributes(tag);
    const key = (attrs.property || attrs.name || attrs.itemprop || '').trim().toLowerCase();
    const content = attrs.content;
    if (!key || content === undefined) continue;
    if (!meta.has(key)) meta.set(key, content);
  }

  let canonicalRaw: string | undefined;
  let faviconRaw: string | undefined;
  for (const tag of extractTags(html, 'link')) {
    const attrs = parseHtmlAttributes(tag);
    const rel = (attrs.rel || '').toLowerCase();
    const href = attrs.href;
    if (!rel || !href) continue;
    if (!canonicalRaw && rel.split(/\s+/).includes('canonical')) canonicalRaw = href;
    if (!faviconRaw && rel.includes('icon')) faviconRaw = href;
  }

  const htmlTag = extractTags(html, 'html')[0];
  const langRaw = htmlTag ? parseHtmlAttributes(htmlTag).lang : undefined;
  const lang = cleanText(langRaw, 20);

  const pageTitle = cleanText(extractTitle(html), TITLE_MAX_LENGTH);

  const metaDescription = cleanText(meta.get('description'), DESCRIPTION_MAX_LENGTH);
  const ogTitle = cleanText(meta.get('og:title'), TITLE_MAX_LENGTH);
  const ogDescription = cleanText(meta.get('og:description'), DESCRIPTION_MAX_LENGTH);
  const ogSiteName = cleanText(meta.get('og:site_name'), SITE_NAME_MAX_LENGTH);
  const ogType = cleanText(meta.get('og:type'), 100);
  const ogUrl = resolvePreviewUrl(meta.get('og:url'), baseUrl);
  const ogImageRaw = meta.get('og:image');
  const ogImage = resolvePreviewUrl(ogImageRaw, baseUrl);

  const twitterCard = cleanText(meta.get('twitter:card'), 50);
  const twitterTitle = cleanText(meta.get('twitter:title'), TITLE_MAX_LENGTH);
  const twitterDescription = cleanText(meta.get('twitter:description'), DESCRIPTION_MAX_LENGTH);
  const twitterImageRaw = meta.get('twitter:image') ?? meta.get('twitter:image:src');
  const twitterImage = resolvePreviewUrl(twitterImageRaw, baseUrl);

  const canonicalUrl = resolvePreviewUrl(canonicalRaw, baseUrl);
  const faviconUrl = resolvePreviewUrl(faviconRaw, baseUrl);

  const title = ogTitle ?? pageTitle ?? twitterTitle;
  const description = ogDescription ?? metaDescription ?? twitterDescription;
  const siteName = ogSiteName;
  const imageUrl = ogImage ?? twitterImage;

  return {
    ...(pageTitle ? { pageTitle } : {}),
    ...(title ? { title } : {}),
    ...(description ? { description } : {}),
    ...(siteName ? { siteName } : {}),
    ...(imageUrl ? { imageUrl } : {}),
    ...(faviconUrl ? { faviconUrl } : {}),
    ...(canonicalUrl ? { canonicalUrl } : {}),
    ...(lang ? { lang } : {}),
    ...(ogTitle ? { ogTitle } : {}),
    ...(ogDescription ? { ogDescription } : {}),
    ...(ogImage ? { ogImage } : {}),
    ...(ogSiteName ? { ogSiteName } : {}),
    ...(ogType ? { ogType } : {}),
    ...(ogUrl ? { ogUrl } : {}),
    ...(twitterCard ? { twitterCard } : {}),
    ...(twitterTitle ? { twitterTitle } : {}),
    ...(twitterDescription ? { twitterDescription } : {}),
    ...(twitterImage ? { twitterImage } : {}),
  };
}

export type LinkPreviewResponse = ParsedLinkPreview & {
  requestedUrl: string;
  finalUrl: string;
  status: number;
  elapsedMs: number;
  fetchedBytes: number;
  contentType: string;
  charset?: string;
};

export function formatLinkPreviewSummary(response: LinkPreviewResponse): string {
  const lines = [
    `Link preview for ${response.requestedUrl}`,
    '',
    `Final URL: ${response.finalUrl}`,
    `Status: ${response.status}`,
    `Content-Type: ${response.contentType}`,
    `Fetched: ${response.fetchedBytes} bytes in ${response.elapsedMs} ms`,
  ];
  const add = (label: string, value: string | undefined) => {
    if (value) lines.push(`${label}: ${value}`);
  };
  add('Title', response.title);
  add('Description', response.description);
  add('Site', response.siteName);
  add('Language', response.lang);
  add('Canonical', response.canonicalUrl);
  add('Image', response.imageUrl);
  add('Favicon', response.faviconUrl);
  add('OG title', response.ogTitle);
  add('OG description', response.ogDescription);
  add('OG image', response.ogImage);
  add('OG type', response.ogType);
  add('OG URL', response.ogUrl);
  add('Twitter card', response.twitterCard);
  add('Twitter title', response.twitterTitle);
  add('Twitter description', response.twitterDescription);
  add('Twitter image', response.twitterImage);
  return lines.join('\n');
}

/** Short, safe user-facing messages. Never include the underlying error message. */
export function describeFetchError(code: string | undefined): string {
  switch (code) {
    case 'invalid-url':
      return 'That URL is not allowed. Use a full http:// or https:// address without a username or password.';
    case 'blocked-address':
      return 'That address is blocked. This instance only contacts public internet addresses.';
    case 'too-many-redirects':
      return 'The URL redirected too many times. Check the address and try again.';
    case 'too-large':
      return 'The page is too large to inspect. This tool reads at most 256 KB.';
    case 'timeout':
      return 'The site did not respond in time. Try again or use a different URL.';
    case 'network':
      return 'Could not connect to that site. Check the address and try again.';
    default:
      return 'The preview failed. Check the URL and try again.';
  }
}
