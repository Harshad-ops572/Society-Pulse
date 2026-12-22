import { IComplaint } from '@/types';
import { connectDB } from '@/lib/db';
import AuditLogModel from '@/models/AuditLog';
import ComplaintModel from '@/models/Complaint';
import { updateComplaint } from '@/lib/dataStore';

export interface SafetyEscalationPayload {
  complaintId: string;
  summary: string;
  category: string;
  urgency: string;
  urgencyScore: number;
  wing: string;
  flatNumber: string;
  reason: string;
  isSafetyRisk: boolean;
  reportedAt: string;
}

export interface SafetyNotificationChannel {
  name: string;
  send: (payload: SafetyEscalationPayload) => Promise<boolean>;
}

/**
 * Webhook notification channel (activated when SAFETY_WEBHOOK_URL is configured).
 */
const webhookChannel: SafetyNotificationChannel = {
  name: 'webhook',
  async send(payload: SafetyEscalationPayload): Promise<boolean> {
    const url = process.env.SAFETY_WEBHOOK_URL?.trim();
    if (!url) return false;
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 5000);
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ event: 'safety_escalation', ...payload }),
        signal: controller.signal,
      });
      clearTimeout(timeout);
      return res.ok;
    } catch (err) {
      console.error('Safety webhook notification failed:', err);
      return false;
    }
  },
};

/**
 * Email notification stub behind the same interface (activated when SAFETY_ALERT_EMAIL is configured).
 * Replace the body with your transactional email provider (Resend / SES / SMTP).
 */
const emailStubChannel: SafetyNotificationChannel = {
  name: 'email_stub',
  async send(payload: SafetyEscalationPayload): Promise<boolean> {
    const recipient = process.env.SAFETY_ALERT_EMAIL?.trim();
    if (!recipient) return false;
    console.info(
      `[SafetyAlertEmailStub] Would email ${recipient}: ${payload.complaintId} (${payload.urgency.toUpperCase()}) - ${payload.summary}`
    );
    return true;
  },
};

const DEFAULT_CHANNELS: SafetyNotificationChannel[] = [webhookChannel, emailStubChannel];

export interface SafetyEscalationResult {
  escalated: boolean;
  skipped?: boolean;
  deliveredChannels: string[];
  note: string;
  escalatedAt?: Date;
}

/**
 * Immediate safety-escalation path for critical or safety-hazard complaints.
 * Does not wait for the daily digest cron.
 * Idempotent: uses `escalatedAt` / `safetyEscalated` (and an atomic MongoDB
 * claim when connected) so the same ticket is never escalated twice.
 */
export async function escalateSafetyRisk(
  complaint: Pick<
    IComplaint,
    | 'complaintId'
    | 'summary'
    | 'category'
    | 'urgency'
    | 'urgencyScore'
    | 'wing'
    | 'flatNumber'
    | 'urgencyReason'
    | 'isSafetyRisk'
    | 'safetyEscalated'
    | 'escalatedAt'
  >,
  channels: SafetyNotificationChannel[] = DEFAULT_CHANNELS
): Promise<SafetyEscalationResult> {
  if (complaint.escalatedAt || complaint.safetyEscalated) {
    return {
      escalated: false,
      skipped: true,
      deliveredChannels: [],
      note: 'Safety escalation already recorded for this ticket.',
    };
  }

  const now = new Date();
  let conn: Awaited<ReturnType<typeof connectDB>> = null;
  try {
    conn = await connectDB();
  } catch (err) {
    console.error('Safety escalation DB check failed:', err);
  }

  if (conn) {
    try {
      const claimed = await ComplaintModel.findOneAndUpdate(
        {
          complaintId: complaint.complaintId,
          escalatedAt: null,
          safetyEscalated: { $ne: true },
        },
        {
          $set: {
            escalatedAt: now,
            safetyEscalated: true,
          },
        },
        { returnDocument: 'after' }
      ).lean();

      if (!claimed) {
        const existing = await ComplaintModel.findOne({ complaintId: complaint.complaintId })
          .select('escalatedAt safetyEscalated')
          .lean();
        if (existing) {
          return {
            escalated: false,
            skipped: true,
            deliveredChannels: [],
            note: 'Safety escalation already recorded for this ticket.',
          };
        }
      }
    } catch (err) {
      console.error('Failed to atomically claim safety escalation:', err);
    }
  } else {
    try {
      await updateComplaint(complaint.complaintId, {
        escalatedAt: now,
        safetyEscalated: true,
      });
    } catch (err) {
      console.error('Failed to persist fallback safety escalation marker:', err);
    }
  }

  const payload: SafetyEscalationPayload = {
    complaintId: complaint.complaintId,
    summary: complaint.summary,
    category: complaint.category,
    urgency: complaint.urgency,
    urgencyScore: complaint.urgencyScore,
    wing: complaint.wing,
    flatNumber: complaint.flatNumber,
    reason: complaint.urgencyReason || 'Safety hazard or critical urgency detected',
    isSafetyRisk: complaint.isSafetyRisk,
    reportedAt: now.toISOString(),
  };

  const deliveredChannels: string[] = [];
  for (const channel of channels) {
    try {
      const ok = await channel.send(payload);
      if (ok) deliveredChannels.push(channel.name);
    } catch (err) {
      console.error(`Safety notification channel "${channel.name}" threw:`, err);
    }
  }

  const note =
    deliveredChannels.length > 0
      ? `Safety escalation triggered via ${deliveredChannels.join(', ')}.`
      : 'Safety hazard flagged immediately for committee attention (no external webhook/email configured yet).';

  try {
    if (conn) {
      await AuditLogModel.create({
        action: 'safety_escalation',
        actorName: 'Safety Escalation Router',
        actorRole: 'admin',
        details: `${complaint.complaintId}: ${payload.reason} (${
          deliveredChannels.length > 0 ? `sent via ${deliveredChannels.join(', ')}` : 'dashboard alert only'
        })`,
        count: 1,
        targetType: 'complaint',
      });
    }
  } catch (err) {
    console.error('Failed to record safety escalation audit log:', err);
  }

  return {
    escalated: true,
    skipped: false,
    deliveredChannels,
    note,
    escalatedAt: now,
  };
}
