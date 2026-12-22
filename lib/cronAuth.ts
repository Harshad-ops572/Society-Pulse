import crypto from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import { getSessionFromRequest } from '@/lib/auth';

function constantTimeEquals(provided: string, expected: string): boolean {
  // Hash both values to fixed 32-byte SHA-256 digests so timingSafeEqual never leaks length
  const a = crypto.createHash('sha256').update(provided, 'utf8').digest();
  const b = crypto.createHash('sha256').update(expected, 'utf8').digest();
  return crypto.timingSafeEqual(a, b);
}

export interface CronAuthResult {
  authorized: boolean;
  response?: NextResponse;
}

/**
 * Shared authentication check for all /api/cron/* routes.
 * - Fails closed with 503 whenever CRON_SECRET is unset (unless an admin triggers a route with allowAdminSession).
 * - Never reads secrets from URL query parameters.
 * - Compares secrets with crypto.timingSafeEqual.
 */
export function verifyCronRequest(
  req: NextRequest,
  options: { allowAdminSession?: boolean } = {}
): CronAuthResult {
  if (options.allowAdminSession) {
    const session = getSessionFromRequest(req);
    if (session?.role === 'admin') {
      return { authorized: true };
    }
  }

  const expectedSecret = process.env.CRON_SECRET?.trim();
  if (!expectedSecret) {
    return {
      authorized: false,
      response: NextResponse.json(
        { error: 'Cron endpoint is disabled because CRON_SECRET is not configured.' },
        { status: 503 }
      ),
    };
  }

  const authHeader = req.headers.get('authorization');
  const bearerToken = authHeader?.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
  const headerToken = req.headers.get('x-cron-secret')?.trim() || '';
  const provided = bearerToken || headerToken;

  if (!provided || !constantTimeEquals(provided, expectedSecret)) {
    return {
      authorized: false,
      response: NextResponse.json({ error: 'Unauthorized cron invocation' }, { status: 401 }),
    };
  }

  return { authorized: true };
}
