import { NextRequest, NextResponse } from 'next/server';
import { verifyCronRequest } from '@/lib/cronAuth';
import { runSlaEscalation } from '@/lib/escalation';

export async function GET(req: NextRequest) {
  return handleEscalateCron(req);
}

export async function POST(req: NextRequest) {
  return handleEscalateCron(req);
}

async function handleEscalateCron(req: NextRequest) {
  try {
    const auth = verifyCronRequest(req, { allowAdminSession: true });
    if (!auth.authorized) {
      return auth.response!;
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
