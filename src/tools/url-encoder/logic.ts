export type UrlMode = 'encode' | 'decode' | 'parse';

export type UrlParts = {
  href: string;
  protocol: string;
  hostname: string;
  port: string;
  pathname: string;
  search: string;
  hash: string;
  username: string;
  params: Array<{ key: string; value: string }>;
};

export type UrlResult = { ok: true; output: string; parts?: UrlParts } | { ok: false; error: string };

export function transformUrl(input: string, mode: UrlMode, componentOnly = true): UrlResult {
  if (!input.trim()) return { ok: true, output: '' };
  try {
    if (mode === 'encode') {
      return { ok: true, output: componentOnly ? encodeURIComponent(input) : encodeURI(input) };
    }
    if (mode === 'decode') {
      return { ok: true, output: componentOnly ? decodeURIComponent(input) : decodeURI(input) };
    }
    const url = new URL(input);
    const params: Array<{ key: string; value: string }> = [];
    url.searchParams.forEach((paramValue, key) => params.push({ key, value: paramValue }));
    return {
      ok: true,
      output: url.href,
      parts: {
        href: url.href,
        protocol: url.protocol.replace(':', ''),
        hostname: url.hostname,
        port: url.port,
        pathname: url.pathname,
        search: url.search,
        hash: url.hash,
        username: url.username,
        params,
      },
    };
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : 'That is not a valid URL or encoding.' };
  }
}
