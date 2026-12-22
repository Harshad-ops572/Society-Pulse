import { NextRequest, NextResponse } from 'next/server';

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

/**
 * Resolves the client IP safely.
 * Only trusts `x-forwarded-for` when running on Vercel (where the edge overwrites it),
 * taking the first entry. Outside Vercel, ignores spoofable forwarding headers so
 * clients cannot bypass rate limits by rotating headers.
 */
export function getClientIp(req: NextRequest): string {
  if (process.env.VERCEL) {
    const forwarded = req.headers.get('x-forwarded-for');
    if (forwarded) {
      const first = forwarded.split(',')[0]?.trim();
      if (first) return first;
    }
    const realIp = req.headers.get('x-real-ip')?.trim();
    if (realIp) return realIp;
  }
  return '127.0.0.1';
}

/**
 * Standard 429 response with both `Retry-After` header and `resetAt` / `retryAfter` JSON fields.
 */
export function rateLimitExceededResponse(
  rl: RateLimitResult,
  errorMessage: string,
  extraHeaders?: Record<string, string>
): NextResponse {
  const retryAfter = Math.max(1, Math.ceil((rl.resetAt - Date.now()) / 1000));
  return NextResponse.json(
    {
      error: errorMessage,
      resetAt: rl.resetAt,
      retryAfter,
      remaining: 0,
    },
    {
      status: 429,
      headers: {
        'Retry-After': String(retryAfter),
        'X-RateLimit-Remaining': '0',
        ...extraHeaders,
      },
    }
  );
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
        ['PTTL', key],
      ]),
    });

    if (!res.ok) {
      return checkRateLimit(bucket, ip, maxRequests, windowMs);
    }

    const data = (await res.json()) as Array<{ result?: number }>;
    const count = Number(data?.[0]?.result ?? 1);
    const pttl = Number(data?.[2]?.result ?? -1);
    const resetAt = Date.now() + (pttl > 0 ? pttl : windowMs);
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
