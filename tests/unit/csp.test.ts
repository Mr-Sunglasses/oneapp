import { describe, expect, it } from 'vitest';
import { buildContentSecurityPolicy, generateNonce } from '@/lib/server/csp';

function directive(policy: string, name: string): string | undefined {
  return policy
    .split(';')
    .map((part) => part.trim())
    .find((part) => part.startsWith(`${name} `));
}

describe('CSP nonce', () => {
  it('generates unique base64 nonces per call', () => {
    const first = generateNonce();
    const second = generateNonce();
    expect(first).not.toBe(second);
    expect(first.length).toBeGreaterThanOrEqual(32);
    expect(first).toMatch(/^[A-Za-z0-9+/]+=*$/);
  });
});

describe('buildContentSecurityPolicy', () => {
  it('uses the nonce with strict-dynamic and wasm-unsafe-eval in production', () => {
    const nonce = 'abc123+/=';
    const policy = buildContentSecurityPolicy(nonce, false);
    const scriptSrc = directive(policy, 'script-src');

    expect(scriptSrc).toBe(
      `script-src 'self' 'nonce-${nonce}' 'strict-dynamic' 'wasm-unsafe-eval'`,
    );
    expect(scriptSrc).not.toContain("'unsafe-inline'");
    expect(scriptSrc).not.toContain("'unsafe-eval'");
  });

  it('adds unsafe-eval only in development', () => {
    const policy = buildContentSecurityPolicy('nonce-value', true);
    const scriptSrc = directive(policy, 'script-src');

    expect(scriptSrc).toContain("'unsafe-eval'");
    expect(scriptSrc).toContain("'nonce-nonce-value'");
    expect(scriptSrc).not.toContain("'unsafe-inline'");
  });

  it('keeps the rest of the deny-by-default policy', () => {
    const policy = buildContentSecurityPolicy('n', false);

    expect(directive(policy, 'default-src')).toBe("default-src 'self'");
    expect(directive(policy, 'style-src')).toBe("style-src 'self' 'unsafe-inline'");
    expect(directive(policy, 'img-src')).toBe("img-src 'self' data: blob:");
    expect(directive(policy, 'font-src')).toBe("font-src 'self' data:");
    expect(directive(policy, 'connect-src')).toBe("connect-src 'self'");
    expect(directive(policy, 'media-src')).toBe("media-src 'self' blob:");
    expect(directive(policy, 'worker-src')).toBe("worker-src 'self' blob:");
    expect(directive(policy, 'frame-src')).toBe("frame-src 'self' blob:");
    expect(directive(policy, 'manifest-src')).toBe("manifest-src 'self'");
    expect(directive(policy, 'form-action')).toBe("form-action 'self'");
    expect(directive(policy, 'base-uri')).toBe("base-uri 'self'");
    expect(directive(policy, 'object-src')).toBe("object-src 'none'");
    expect(directive(policy, 'frame-ancestors')).toBe("frame-ancestors 'none'");
  });
});
