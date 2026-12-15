import { describe, expect, it } from 'vitest';
import {
  getLoginRateLimiter,
  getRateLimiter,
  LOGIN_RATE_LIMIT_PER_MIN,
  RateLimiter,
} from '@/lib/server/rate-limit';

describe('RateLimiter', () => {
  it('limits per IP and refills after the window', () => {
    let now = 1_000_000;
    const limiter = new RateLimiter(2, 100, 10, () => now);
    expect(limiter.consume('1.1.1.1').ok).toBe(true);
    expect(limiter.consume('1.1.1.1').ok).toBe(true);
    const blocked = limiter.consume('1.1.1.1');
    expect(blocked.ok).toBe(false);
    if (!blocked.ok) expect(blocked.retryAfterSeconds).toBe(60);
    expect(limiter.consume('2.2.2.2').ok).toBe(true);
    now += 60_001;
    expect(limiter.consume('1.1.1.1').ok).toBe(true);
  });

  it('applies a global limit across IPs', () => {
    const limiter = new RateLimiter(10, 2, 10, () => 5000);
    expect(limiter.consume('a').ok).toBe(true);
    expect(limiter.consume('b').ok).toBe(true);
    const blocked = limiter.consume('c');
    expect(blocked.ok).toBe(false);
  });

  it('caps concurrent requests and releases slots idempotently', () => {
    const limiter = new RateLimiter(100, 100, 2);
    const releaseA = limiter.enter();
    const releaseB = limiter.enter();
    expect(releaseA).not.toBeNull();
    expect(releaseB).not.toBeNull();
    expect(limiter.enter()).toBeNull();
    expect(limiter.activeCount).toBe(2);
    releaseA?.();
    releaseA?.();
    expect(limiter.activeCount).toBe(1);
    const releaseC = limiter.enter();
    expect(releaseC).not.toBeNull();
    releaseB?.();
    releaseC?.();
    expect(limiter.activeCount).toBe(0);
  });

  it('can be reset', () => {
    const limiter = new RateLimiter(1, 1, 1);
    expect(limiter.consume('a').ok).toBe(true);
    expect(limiter.consume('a').ok).toBe(false);
    limiter.reset();
    expect(limiter.consume('a').ok).toBe(true);
  });
});

describe('getLoginRateLimiter', () => {
  it('is a dedicated 10-per-minute per-IP limiter separate from server tools', () => {
    const login = getLoginRateLimiter();
    const shared = getRateLimiter(60, 1000, 10);
    login.reset();
    shared.reset();
    try {
      expect(LOGIN_RATE_LIMIT_PER_MIN).toBe(10);
      expect(getLoginRateLimiter()).toBe(login);
      for (let attempt = 0; attempt < 10; attempt += 1) {
        expect(login.consume('203.0.113.5').ok).toBe(true);
      }
      const blocked = login.consume('203.0.113.5');
      expect(blocked.ok).toBe(false);
      if (!blocked.ok) expect(blocked.retryAfterSeconds).toBeGreaterThan(0);
      expect(login.consume('203.0.113.6').ok).toBe(true);

      // The server-tool bucket is untouched by login attempts.
      for (let attempt = 0; attempt < 60; attempt += 1) {
        expect(shared.consume('203.0.113.5').ok).toBe(true);
      }
    } finally {
      login.reset();
      shared.reset();
    }
  });
});
