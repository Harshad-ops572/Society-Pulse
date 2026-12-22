import { NextRequest, NextResponse } from 'next/server';
import { verifyCronRequest } from '@/lib/cronAuth';
import { runDatabaseSeed } from '@/lib/seedData';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  try {
    const auth = verifyCronRequest(req);
    if (!auth.authorized) {
      return auth.response!;
    }

    const result = await runDatabaseSeed();
    return NextResponse.json({
      success: true,
      message: 'Automated daily demo data reset completed',
      result,
    });
  } catch (err) {
    console.error('Daily cron reset demo error:', err);
    return NextResponse.json({ error: 'Daily cron reset failed' }, { status: 500 });
  }
}
