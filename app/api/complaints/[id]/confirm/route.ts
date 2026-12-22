import { NextRequest, NextResponse } from 'next/server';
import { getComplaintByReadableId, updateComplaint } from '@/lib/dataStore';
import { escalateSafetyRisk } from '@/lib/notifications';
import { readJsonBody } from '@/lib/http';
import { residentConfirmSchema } from '@/lib/validators';
import { ComplaintStatus, TimelineEvent, UrgencyLevel } from '@/types';

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const complaint = await getComplaintByReadableId(id);
    if (!complaint) {
      return NextResponse.json({ error: 'Complaint not found' }, { status: 404 });
    }

    const bodyResult = await readJsonBody(req, 8 * 1024);
    if (!bodyResult.ok) return bodyResult.response;
    const parsed = residentConfirmSchema.safeParse(bodyResult.data);
    if (!parsed.success) {
      return NextResponse.json(
        { error: 'Invalid confirmation payload', details: parsed.error.issues },
        { status: 400 }
      );
    }

    const { resolved, feedback } = parsed.data;
    const timeline: TimelineEvent[] = [...(complaint.timeline || [])];

    if (resolved) {
      timeline.push({
        status: 'resolved',
        note: `Resident confirmed resolution: "${feedback || 'Satisfied with resolution'}"`,
        by: complaint.residentName,
        at: new Date(),
      });

      const updated = await updateComplaint(complaint.complaintId, {
        residentConfirmed: true,
        timeline,
      });

      return NextResponse.json({
        success: true,
        status: 'resolved',
        message: 'Thank you for confirming the resolution!',
        complaint: updated,
      });
    } else {
      // Reopen complaint automatically!
      const newStatus: ComplaintStatus = 'reopened';
      timeline.push({
        status: newStatus,
        note: `Resident reported NOT resolved: "${feedback || 'Issue persists'}". Automatically reopened.`,
        by: complaint.residentName,
        at: new Date(),
      });

      // Elevate urgency if below high, without ever downgrading critical/safety tickets
      const newUrgency: UrgencyLevel =
        complaint.urgency === 'critical' || complaint.isSafetyRisk ? 'critical' : 'high';
      const newScore = Math.max(complaint.urgencyScore, newUrgency === 'critical' ? 90 : 75);
      let updated = await updateComplaint(complaint.complaintId, {
        status: newStatus,
        residentConfirmed: false,
        resolvedAt: null,
        archivedAt: null,
        urgency: newUrgency,
        urgencyScore: newScore,
        timeline,
      });

      if (
        updated &&
        (newUrgency === 'critical' || complaint.isSafetyRisk) &&
        !updated.escalatedAt &&
        !updated.safetyEscalated
      ) {
        try {
          const escalationOutcome = await escalateSafetyRisk({
            complaintId: updated.complaintId,
            summary: updated.summary,
            category: updated.category,
            urgency: newUrgency,
            urgencyScore: newScore,
            wing: updated.wing,
            flatNumber: updated.flatNumber,
            urgencyReason: `Resident reopened critical/safety ticket: ${feedback || 'Issue persists'}`,
            isSafetyRisk: Boolean(updated.isSafetyRisk),
            safetyEscalated: updated.safetyEscalated,
            escalatedAt: updated.escalatedAt,
          });
          if (escalationOutcome.escalated) {
            const withEscalation = await updateComplaint(updated.complaintId, {
              safetyEscalated: true,
              escalatedAt: escalationOutcome.escalatedAt || new Date(),
              timeline: [
                ...(updated.timeline || []),
                {
                  status: updated.status,
                  note: escalationOutcome.note,
                  by: 'Safety Escalation Router',
                  at: new Date(),
                },
              ],
            });
            if (withEscalation) updated = withEscalation;
          }
        } catch (escErr) {
          console.error(`Reopen safety escalation failed for ${complaint.complaintId}:`, escErr);
        }
      }

      return NextResponse.json({
        success: true,
        status: 'reopened',
        message: 'Complaint has been reopened. The committee has been notified.',
        complaint: updated,
      });
    }
  } catch (err) {
    console.error('Resident confirmation error:', err);
    return NextResponse.json({ error: 'Failed to process confirmation' }, { status: 500 });
  }
}
