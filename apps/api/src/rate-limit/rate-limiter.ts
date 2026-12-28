export type RateLimitDecision = { allowed: true } | { allowed: false; retryAfterSeconds: number };

interface Window {
  startedAt: number;
  count: number;
}

export const RATE_LIMITER = Symbol('RATE_LIMITER');

/**
 * Fixed-window counter per key, kept in the memory of this instance.
 * The window of a key opens with its first request and lasts `windowMs`;
 * within it at most `limit` requests are allowed.
 */
export class RateLimiter {
  private readonly windows = new Map<string, Window>();

  constructor(
    private readonly clock: () => number = Date.now,
    readonly limit: number = 60,
    readonly windowMs: number = 60_000,
  ) {
    if (!Number.isInteger(limit) || limit < 1) {
      throw new Error('limit must be a positive integer');
    }
    if (!Number.isFinite(windowMs) || windowMs <= 0) {
      throw new Error('windowMs must be positive');
    }
  }

  /** Counts a request for `key` if it is allowed; rejected requests are not counted. */
  hit(key: string): RateLimitDecision {
    const now = this.clock();
    this.forgetExpired(now);
    const window = this.windows.get(key);
    if (!window) {
      this.windows.set(key, { startedAt: now, count: 1 });
      return { allowed: true };
    }
    if (window.count < this.limit) {
      window.count += 1;
      return { allowed: true };
    }
    const remainingMs = window.startedAt + this.windowMs - now;
    return { allowed: false, retryAfterSeconds: Math.max(1, Math.ceil(remainingMs / 1000)) };
  }

  /** Number of keys with an open window. */
  get size(): number {
    return this.windows.size;
  }

  private forgetExpired(now: number): void {
    for (const [key, window] of this.windows) {
      if (now - window.startedAt >= this.windowMs) {
        this.windows.delete(key);
      }
    }
  }
}
