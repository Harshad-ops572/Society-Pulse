import { getAllComplaints, updateComplaint } from '@/lib/dataStore';
import { escalateSafetyRisk } from '@/lib/notifications';
import { TimelineEvent, UrgencyLevel } from '@/types';

const LAZY_ESCALATION_COOLDOWN_MS = 30 * 60 * 1000; // 30 minutes
const DEDUPE_NOTE_WINDOW_MS = 6 * 60 * 60 * 1000; // Avoid repeating identical escalation note within 6 hours

let lastRunTimestamp = 0;

export interface EscalatedItem {
  complaintId: string;
  prevUrgency: UrgencyLevel;
  newUrgency: UrgencyLevel;
  hoursOverdue: number;
}

export interface EscalationRunResult {
  skipped: boolean;
  escalatedCount: number;
  escalated: EscalatedItem[];
}

/**
 * Evaluates all open complaints for SLA breaches and escalates urgency tiers.
 * Used by:
 *  - /api/cron/escalate (forced)
 *  - /api/cron/digest (forced, before generating daily summary)
 *  - /api/digest (lazy/throttled so Vercel Hobby daily-cron limit doesn't leave SLAs stale)
 */
export async function runSlaEscalation(options: { force?: boolean } = {}): Promise<EscalationRunResult> {
  const now = Date.now();
  if (!options.force && now - lastRunTimestamp < LAZY_ESCALATION_COOLDOWN_MS) {
    return { skipped: true, escalatedCount: 0, escalated: [] };
  }

  lastRunTimestamp = now;

  const complaints = await getAllComplaints({ status: 'all' });
  const escalated: EscalatedItem[] = [];

  for (const c of complaints) {
    if (c.status === 'resolved' || c.status === 'rejected') continue;
    if (!c.slaDueAt) continue;

    const due = new Date(c.slaDueAt).getTime();
    if (Number.isNaN(due) || due >= now) continue;

    let newUrgency: UrgencyLevel = c.urgency;
    let newScore = c.urgencyScore;

    if (c.urgency === 'low') {
      newUrgency = 'medium';
      newScore = Math.max(c.urgencyScore, 55);
    } else if (c.urgency === 'medium') {
      newUrgency = 'high';
      newScore = Math.max(c.urgencyScore, 80);
    } else if (c.urgency === 'high') {
      newUrgency = 'critical';
      newScore = Math.max(c.urgencyScore, 95);
    }

    const existingTimeline: TimelineEvent[] = Array.isArray(c.timeline) ? c.timeline : [];

    // Avoid spamming timeline if urgency didn't change and we already logged an SLA note recently
    const recentlyLogged = existingTimeline.some((event) => {
      if (event.by !== 'System SLA Escalation Engine') return false;
      const eventTime = new Date(event.at).getTime();
      return !Number.isNaN(eventTime) && now - eventTime < DEDUPE_NOTE_WINDOW_MS;
    });

    if (newUrgency === c.urgency && recentlyLogged) {
      continue;
    }

    const hoursOverdue = Math.max(1, Math.round((now - due) / (1000 * 60 * 60)));
    const timeline: TimelineEvent[] = [
      ...existingTimeline,
      {
        status: c.status,
        note: `SLA breached by ${hoursOverdue}h. Urgency escalated automatically to ${newUrgency.toUpperCase()} (Score: ${newScore}).`,
        by: 'System SLA Escalation Engine',
        at: new Date(),
      },
    ];

    await updateComplaint(c.complaintId, {
      urgency: newUrgency,
      urgencyScore: newScore,
      timeline,
    });

    if (
      newUrgency === 'critical' &&
      c.urgency !== 'critical' &&
      !c.escalatedAt &&
      !c.safetyEscalated
    ) {
      try {
        await escalateSafetyRisk({
          complaintId: c.complaintId,
          summary: c.summary,
          category: c.category,
          urgency: newUrgency,
          urgencyScore: newScore,
          wing: c.wing,
          flatNumber: c.flatNumber,
          urgencyReason: `SLA breached by ${hoursOverdue}h and escalated to CRITICAL`,
          isSafetyRisk: Boolean(c.isSafetyRisk),
          safetyEscalated: c.safetyEscalated,
          escalatedAt: c.escalatedAt,
        });
      } catch (err) {
        console.error('SLA breach safety escalation failed:', err);
      }
    }

    escalated.push({
      complaintId: c.complaintId,
      prevUrgency: c.urgency,
      newUrgency,
      hoursOverdue,
    });
  }

  return {
    skipped: false,
    escalatedCount: escalated.length,
    escalated,
  };
}
