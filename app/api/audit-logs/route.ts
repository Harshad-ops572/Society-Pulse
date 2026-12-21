import { NextRequest, NextResponse } from 'next/server';
import { getSessionFromRequest } from '@/lib/auth';
import { connectDB } from '@/lib/db';
import AuditLogModel from '@/models/AuditLog';
import { getAllComplaints } from '@/lib/dataStore';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  try {
    const session = getSessionFromRequest(req);
    if (!session) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const conn = await connectDB();
    if (conn) {
      const logs = await AuditLogModel.find({
        action: { $in: ['ai_override', 'safety_escalation'] },
      })
        .sort({ createdAt: -1 })
        .limit(100)
        .lean();

      return NextResponse.json({ success: true, logs });
    }

    // Fallback: synthesize override view from stored complaints when running locally without Mongo
    const complaints = await getAllComplaints({ scope: 'all', includeArchived: true });
    const logs = complaints
      .filter((c) => c.aiOverridden)
      .map((c) => ({
        _id: `override-${c.complaintId}`,
        action: 'ai_override',
        actorName: c.overriddenBy || 'Committee Member',
        actorRole: 'member',
        details: `${c.complaintId}: ${
          c.originalAiCategory ? `category ${c.originalAiCategory} → ${c.category}` : ''
        } ${
          c.originalAiUrgency ? `urgency ${c.originalAiUrgency} → ${c.urgency}` : ''
        }`.trim(),
        count: 1,
        targetType: 'complaint',
        createdAt: c.updatedAt,
      }));

    return NextResponse.json({ success: true, logs });
  } catch (err) {
    console.error('Audit logs GET error:', err);
    return NextResponse.json({ error: 'Failed to load audit trail' }, { status: 500 });
  }
}
