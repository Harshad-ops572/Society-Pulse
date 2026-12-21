import { NextRequest, NextResponse } from 'next/server';
import { getSessionFromRequest } from '@/lib/auth';
import { runSlaEscalation } from '@/lib/escalation';

export async function GET(req: NextRequest) {
  return handleEscalateCron(req);
}

export async function POST(req: NextRequest) {
  return handleEscalateCron(req);
}

async function handleEscalateCron(req: NextRequest) {
  try {
    const authHeader = req.headers.get('authorization');
    const secret =
      req.nextUrl.searchParams.get('secret') ||
      (authHeader && authHeader.replace('Bearer ', ''));

    const expectedSecret = process.env.CRON_SECRET || 'local-cron-secret-123';
    const session = getSessionFromRequest(req);
    const isAdmin = session?.role === 'admin';

    if (secret !== expectedSecret && !isAdmin) {
      return NextResponse.json({ error: 'Unauthorized cron invocation' }, { status: 401 });
    }

    const result = await runSlaEscalation({ force: true });

    return NextResponse.json({
      success: true,
      escalatedCount: result.escalatedCount,
      escalated: result.escalated,
    });
  } catch (err) {
    console.error('Escalation Cron error:', err);
    return NextResponse.json({ error: 'Failed to run escalation cron' }, { status: 500 });
  }
}
