import 'server-only';

type Bucket = { count: number; resetAt: number };

export type RateLimitResult = { ok: true } | { ok: false; retryAfterSeconds: number };

/**
 * In-memory fixed-window limiter. One process only, as planned (single
 * container, single instance). A restart clears counters by design.
 */
export class RateLimiter {
  private buckets = new Map<string, Bucket>();
  private active = 0;
  private lastSweep = 0;

  constructor(
    private readonly perIpPerMin: number,
    private readonly globalPerMin: number,
    private readonly concurrency: number,
    private readonly now: () => number = () => Date.now(),
  ) {}

  consume(ip: string): RateLimitResult {
    const now = this.now();
    this.sweep(now);
    const ipResult = this.increment(`ip:${ip}`, this.perIpPerMin, now);
    if (!ipResult.ok) return ipResult;
    const globalResult = this.increment('global', this.globalPerMin, now);
    if (!globalResult.ok) return globalResult;
    return { ok: true };
  }

  /** Reserve a concurrency slot. Call the returned function in `finally`. */
  enter(): (() => void) | null {
    if (this.active >= this.concurrency) return null;
    this.active += 1;
    let released = false;
    return () => {
      if (released) return;
      released = true;
      this.active = Math.max(0, this.active - 1);
    };
  }

  get activeCount(): number {
    return this.active;
  }

  reset(): void {
    this.buckets.clear();
    this.active = 0;
    this.lastSweep = 0;
  }

  private increment(key: string, limit: number, now: number): RateLimitResult {
    const existing = this.buckets.get(key);
    if (!existing || existing.resetAt <= now) {
      this.buckets.set(key, { count: 1, resetAt: now + 60_000 });
      return { ok: true };
    }
    if (existing.count >= limit) {
      return { ok: false, retryAfterSeconds: Math.max(1, Math.ceil((existing.resetAt - now) / 1000)) };
    }
    existing.count += 1;
    return { ok: true };
  }

  private sweep(now: number): void {
    if (now - this.lastSweep < 60_000) return;
    this.lastSweep = now;
    for (const [key, bucket] of this.buckets) {
      if (bucket.resetAt <= now) this.buckets.delete(key);
    }
  }
}

export const LOGIN_RATE_LIMIT_PER_MIN = 10;
export const DOWNLOAD_RATE_LIMIT_PER_MIN = 120;
export const DOWNLOAD_CONCURRENCY = 8;

const globalStore = globalThis as typeof globalThis & {
  __oneappRateLimiter?: { signature: string; limiter: RateLimiter };
  __oneappLoginRateLimiter?: RateLimiter;
  __oneappDownloadRateLimiter?: RateLimiter;
};

export function getRateLimiter(perIpPerMin: number, globalPerMin: number, concurrency: number): RateLimiter {
  const signature = `${perIpPerMin}:${globalPerMin}:${concurrency}`;
  if (!globalStore.__oneappRateLimiter || globalStore.__oneappRateLimiter.signature !== signature) {
    globalStore.__oneappRateLimiter = {
      signature,
      limiter: new RateLimiter(perIpPerMin, globalPerMin, concurrency),
    };
  }
  return globalStore.__oneappRateLimiter.limiter;
}

/** Dedicated per-IP limiter for password sign-in attempts, separate from server tools. */
export function getLoginRateLimiter(): RateLimiter {
  if (!globalStore.__oneappLoginRateLimiter) {
    globalStore.__oneappLoginRateLimiter = new RateLimiter(
      LOGIN_RATE_LIMIT_PER_MIN,
      Number.POSITIVE_INFINITY,
      Number.POSITIVE_INFINITY,
    );
  }
  return globalStore.__oneappLoginRateLimiter;
}

/** Dedicated per-IP limiter and concurrency cap for file drop downloads. */
export function getDownloadRateLimiter(): RateLimiter {
  if (!globalStore.__oneappDownloadRateLimiter) {
    globalStore.__oneappDownloadRateLimiter = new RateLimiter(
      DOWNLOAD_RATE_LIMIT_PER_MIN,
      Number.POSITIVE_INFINITY,
      DOWNLOAD_CONCURRENCY,
    );
  }
  return globalStore.__oneappDownloadRateLimiter;
}
