import { NextRequest } from 'next/server';

interface RateLimitRecord {
  count: number;
  resetAt: number;
}

export interface RateLimitResult {
  allowed: boolean;
  remaining: number;
  resetAt: number;
  durable: boolean;
}

const rateLimitStores = new Map<string, Map<string, RateLimitRecord>>();

export function getClientIp(req: NextRequest): string {
  const forwarded = req.headers.get('x-forwarded-for');
  if (forwarded) {
    return forwarded.split(',')[0].trim();
  }
  const realIp = req.headers.get('x-real-ip');
  if (realIp) {
    return realIp.trim();
  }
  return '127.0.0.1';
}

/**
 * In-memory per-instance rate limiter (suitable for local dev / single-instance only).
 * NOTE: On Vercel serverless, each warm Lambda instance keeps its own memory, so an
 * attacker spread across instances can exceed this cap. Use `checkRateLimitDurable`
 * with UPSTASH_REDIS_REST_URL + UPSTASH_REDIS_REST_TOKEN for distributed enforcement.
 */
export function checkRateLimit(
  bucket: string,
  ip: string,
  maxRequests: number = 10,
  windowMs: number = 60 * 1000
): RateLimitResult {
  let store = rateLimitStores.get(bucket);
  if (!store) {
    store = new Map<string, RateLimitRecord>();
    rateLimitStores.set(bucket, store);
  }

  const now = Date.now();
  const record = store.get(ip);

  if (!record || now > record.resetAt) {
    const newRecord = { count: 1, resetAt: now + windowMs };
    store.set(ip, newRecord);
    return { allowed: true, remaining: maxRequests - 1, resetAt: newRecord.resetAt, durable: false };
  }

  if (record.count >= maxRequests) {
    return { allowed: false, remaining: 0, resetAt: record.resetAt, durable: false };
  }

  record.count += 1;
  return {
    allowed: true,
    remaining: maxRequests - record.count,
    resetAt: record.resetAt,
    durable: false,
  };
}

/**
 * Optional serverless-safe rate limiter backed by Upstash Redis REST API (zero extra dependencies).
 * Falls back cleanly to `checkRateLimit` when UPSTASH_REDIS_REST_URL / TOKEN are unset.
 */
export async function checkRateLimitDurable(
  bucket: string,
  ip: string,
  maxRequests: number = 10,
  windowMs: number = 60 * 1000
): Promise<RateLimitResult> {
  const restUrl = process.env.UPSTASH_REDIS_REST_URL?.trim();
  const restToken = process.env.UPSTASH_REDIS_REST_TOKEN?.trim();

  if (!restUrl || !restToken) {
    return checkRateLimit(bucket, ip, maxRequests, windowMs);
  }

  const windowSec = Math.max(1, Math.ceil(windowMs / 1000));
  const key = `rl:${bucket}:${ip}`;

  try {
    const res = await fetch(`${restUrl}/pipeline`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${restToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify([
        ['INCR', key],
        ['EXPIRE', key, String(windowSec), 'NX'],
      ]),
    });

    if (!res.ok) {
      return checkRateLimit(bucket, ip, maxRequests, windowMs);
    }

    const data = (await res.json()) as Array<{ result?: number }>;
    const count = Number(data?.[0]?.result ?? 1);
    const resetAt = Date.now() + windowMs;
    return {
      allowed: count <= maxRequests,
      remaining: Math.max(0, maxRequests - count),
      resetAt,
      durable: true,
    };
  } catch {
    return checkRateLimit(bucket, ip, maxRequests, windowMs);
  }
}
