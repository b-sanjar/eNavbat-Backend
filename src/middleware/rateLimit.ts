import type { NextFunction, Request, Response } from 'express';

interface Window {
  count: number;
  resetAt: number;
}

interface RateLimitOptions {
  /** Length of one counting window. */
  windowMs: number;
  /** Requests allowed per key in one window. */
  max: number;
  /** What to count by; defaults to the client's IP address. */
  key?: (req: Request) => string;
  message?: string;
}

const limiters = new Set<Map<string, Window>>();

/** Forgets every count. Tests call this so one test's requests do not limit the next. */
export const resetRateLimits = () => {
  limiters.forEach((windows) => windows.clear());
};

/**
 * A simple fixed-window limiter kept in memory. Enough for one API instance;
 * several instances would need a shared store such as Redis.
 */
export const rateLimit = ({ windowMs, max, key = (req) => req.ip ?? 'unknown', message }: RateLimitOptions) => {
  const windows = new Map<string, Window>();
  limiters.add(windows);

  const sweep = setInterval(() => {
    const now = Date.now();
    windows.forEach((window, id) => {
      if (window.resetAt <= now) windows.delete(id);
    });
  }, windowMs);
  sweep.unref();

  return (req: Request, res: Response, next: NextFunction) => {
    const now = Date.now();
    const id = key(req);
    let window = windows.get(id);
    if (!window || window.resetAt <= now) {
      window = { count: 0, resetAt: now + windowMs };
      windows.set(id, window);
    }
    window.count += 1;

    const remaining = Math.max(0, max - window.count);
    res.setHeader('RateLimit-Limit', String(max));
    res.setHeader('RateLimit-Remaining', String(remaining));
    res.setHeader('RateLimit-Reset', String(Math.ceil((window.resetAt - now) / 1000)));

    if (window.count > max) {
      res.setHeader('Retry-After', String(Math.ceil((window.resetAt - now) / 1000)));
      return res
        .status(429)
        .json({ success: false, data: null, message: message ?? 'Too many requests, please try again later' });
    }
    return next();
  };
};
