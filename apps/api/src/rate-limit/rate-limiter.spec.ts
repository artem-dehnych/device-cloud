import { RateLimiter } from './rate-limiter.js';

describe('RateLimiter', () => {
  let now: number;
  const clock = () => now;

  beforeEach(() => {
    now = 1_000_000;
  });

  it('defaults to 60 requests per minute', () => {
    const limiter = new RateLimiter(clock);
    expect(limiter.limit).toBe(60);
    expect(limiter.windowMs).toBe(60_000);
  });

  it('allows the first 60 requests and rejects the 61st', () => {
    const limiter = new RateLimiter(clock);
    for (let i = 0; i < 60; i += 1) {
      expect(limiter.hit('key')).toEqual({ allowed: true });
    }
    expect(limiter.hit('key')).toEqual({ allowed: false, retryAfterSeconds: 60 });
  });

  it('reports the whole seconds until the window frees up, rounded up', () => {
    const limiter = new RateLimiter(clock, 1, 60_000);
    limiter.hit('key');
    now += 30_500;
    expect(limiter.hit('key')).toEqual({ allowed: false, retryAfterSeconds: 30 });
  });

  it('never reports less than one second', () => {
    const limiter = new RateLimiter(clock, 1, 60_000);
    limiter.hit('key');
    now += 59_999;
    expect(limiter.hit('key')).toEqual({ allowed: false, retryAfterSeconds: 1 });
  });

  it('does not count rejected requests', () => {
    const limiter = new RateLimiter(clock, 1, 60_000);
    limiter.hit('key');
    limiter.hit('key');
    limiter.hit('key');
    now += 60_000;
    expect(limiter.hit('key')).toEqual({ allowed: true });
  });

  it('frees the key once the window rolls over', () => {
    const limiter = new RateLimiter(clock, 2, 60_000);
    limiter.hit('key');
    limiter.hit('key');
    now += 59_999;
    expect(limiter.hit('key').allowed).toBe(false);
    now += 1;
    expect(limiter.hit('key')).toEqual({ allowed: true });
    expect(limiter.hit('key')).toEqual({ allowed: true });
    expect(limiter.hit('key').allowed).toBe(false);
  });

  it('counts each key separately', () => {
    const limiter = new RateLimiter(clock, 1, 60_000);
    expect(limiter.hit('a').allowed).toBe(true);
    expect(limiter.hit('b').allowed).toBe(true);
    expect(limiter.hit('a').allowed).toBe(false);
  });

  it('forgets keys whose window has passed', () => {
    const limiter = new RateLimiter(clock, 1, 60_000);
    limiter.hit('a');
    limiter.hit('b');
    now += 60_000;
    limiter.hit('c');
    expect(limiter.size).toBe(1);
  });

  it.each([
    [0, 60_000],
    [1.5, 60_000],
    [60, 0],
  ])('rejects limit %s and window %s', (limit, windowMs) => {
    expect(() => new RateLimiter(clock, limit, windowMs)).toThrow();
  });
});
