const INTERNAL_ORIGIN = 'http://internal.invalid';

function isLoginPath(pathname: string): boolean {
  return pathname === '/login' || pathname.startsWith('/login/');
}

/**
 * Validate the `next` redirect target after sign-in. Only same-origin absolute
 * paths are allowed, and Next.js will prepend `basePath` itself, so any
 * basePath prefix is removed here to avoid double-prefixing.
 */
export function safeNextPath(value: string | string[] | undefined, basePath = ''): string {
  const raw = Array.isArray(value) ? value[0] : value;
  if (!raw) return '/';
  // Backslashes and control characters have no place in a local path.
  if (/[\u0000-\u001f\u007f-\u009f\\]/.test(raw)) return '/';
  if (!raw.startsWith('/') || raw.startsWith('//')) return '/';

  let resolved: URL;
  try {
    resolved = new URL(raw, INTERNAL_ORIGIN);
  } catch {
    return '/';
  }
  if (resolved.origin !== INTERNAL_ORIGIN) return '/';

  const base = basePath.replace(/\/+$/, '');
  let pathname = resolved.pathname;
  if (base) {
    if (pathname === base) {
      pathname = '/';
    } else if (pathname.startsWith(`${base}/`)) {
      pathname = pathname.slice(base.length) || '/';
    }
  }

  if (isLoginPath(pathname)) return '/';
  return `${pathname}${resolved.search}${resolved.hash}`;
}

export const safeNext = safeNextPath;
