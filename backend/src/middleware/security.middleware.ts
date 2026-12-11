import { Request, RequestHandler } from 'express';
import { AppError } from './error.middleware';

interface RateLimitBucket {
  count: number;
  expires: number;
}

const DEFAULT_DEV_ORIGINS = [
  'http://localhost:5173',
  'http://127.0.0.1:5173',
  'http://localhost:4173',
  'http://127.0.0.1:4173',
];

export function allowedOrigins(): Set<string> {
  const configured =
    process.env.CORS_ORIGINS?.split(',')
      .map((value) => value.trim())
      .filter(Boolean) ?? [];

  if (process.env.NODE_ENV === 'production' && configured.length === 0) {
    throw new Error('CORS_ORIGINS must be configured in production');
  }

  const origins = configured.length > 0 ? configured : DEFAULT_DEV_ORIGINS;

  for (const origin of origins) {
    const url = new URL(origin);
    const isHttp = url.protocol === 'http:' || url.protocol === 'https:';

    if (!isHttp || url.origin !== origin) {
      throw new Error('CORS_ORIGINS must contain exact HTTP(S) origins without trailing slash');
    }
  }

  return new Set(origins);
}

export const securityHeaders: RequestHandler = (_req, res, next) => {
  res.set({
    'X-Content-Type-Options': 'nosniff',
    'X-Frame-Options': 'DENY',
    'Referrer-Policy': 'no-referrer',
    'Cache-Control': 'no-store',
    'Content-Security-Policy': "default-src 'none'; frame-ancestors 'none'",
  });

  next();
};

export function rateLimit(
  max: number,
  windowMs: number,
  keyOf: (req: Request) => string
): RequestHandler {
  const buckets = new Map<string, RateLimitBucket>();
  let nextSweep = 0;

  return (req, res, next) => {
    const now = Date.now();

    if (now >= nextSweep) {
      for (const [key, bucket] of buckets) {
        if (bucket.expires <= now) {
          buckets.delete(key);
        }
      }
      nextSweep = now + 60_000;
    }

    const key = keyOf(req);
    let bucket = buckets.get(key);

    if (!bucket || bucket.expires <= now) {
      if (!bucket && buckets.size >= 10_000) {
        res.set('Retry-After', '60');
        return next(new AppError('Too many requests. Try again later.', 429));
      }

      bucket = { count: 0, expires: now + windowMs };
      buckets.set(key, bucket);
    }

    bucket.count += 1;

    if (bucket.count > max) {
      const retryAfterSeconds = Math.max(1, Math.ceil((bucket.expires - now) / 1000));
      res.set('Retry-After', String(retryAfterSeconds));
      return next(new AppError('Too many requests. Try again later.', 429));
    }

    next();
  };
}

export function ipKey(req: Request): string {
  return req.ip ?? req.socket.remoteAddress ?? 'unknown';
}

export function userKey(req: Request): string {
  return String(req.user?.userId ?? ipKey(req));
}