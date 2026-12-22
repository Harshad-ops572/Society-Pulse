import { NextRequest, NextResponse } from 'next/server';
import { revalidatePath } from 'next/cache';
import {
  createComplaint,
  getAllComplaints,
  getComplaintByReadableId,
  getRecentWingComplaints,
  getSettings,
  updateComplaint,
} from '@/lib/dataStore';
import { triageComplaint } from '@/lib/ai';
import { escalateSafetyRisk } from '@/lib/notifications';
import { complaintSubmitSchema } from '@/lib/validators';
import { generateComplaintId } from '@/lib/utils';
import { getSessionFromRequest, maskPhoneNumber } from '@/lib/auth';
import { readJsonBody } from '@/lib/http';
import { checkRateLimitDurable, getClientIp, rateLimitExceededResponse } from '@/lib/rateLimit';
import ComplaintModel from '@/models/Complaint';
import { IComplaint, UrgencyLevel } from '@/types';

// Idempotency map to prevent duplicate submissions on network retries
const idempotencyMap = new Map<string, { complaint: IComplaint; createdAt: number }>();

export async function POST(req: NextRequest) {
  try {
    const ip = getClientIp(req);
    const rl = await checkRateLimitDurable('complaints_submit', ip, 15, 10 * 60 * 1000);
    if (!rl.allowed) {
      return rateLimitExceededResponse(
        rl,
        'Too many submissions. Please wait a few minutes before submitting again.'
      );
    }

    const bodyResult = await readJsonBody(req, 32 * 1024);
    if (!bodyResult.ok) return bodyResult.response;
    const body = bodyResult.data as Record<string, unknown>;

    // Spam honeypot protection
    if (typeof body.honeypot === 'string' && body.honeypot.trim() !== '') {
      return NextResponse.json({ error: 'Spam detected' }, { status: 400 });
    }

    const parsed = complaintSubmitSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: 'Validation failed', details: parsed.error.issues },
        { status: 400 }
      );
    }

    const {
      text,
      wing,
      flatNumber,
      commonArea,
      residentName,
      phone,
      photoUrl,
      attachmentId,
      voiceTranscript,
      confirmedCategory,
      reportSeparately,
      idempotencyKey,
    } = parsed.data;

    // Check Idempotency key to prevent duplicate tickets on network retries
    if (idempotencyKey && idempotencyMap.has(idempotencyKey)) {
      const existing = idempotencyMap.get(idempotencyKey)!;
      return NextResponse.json({
        success: true,
        complaint: existing.complaint,
        isIdempotent: true,
        message: `Complaint retrieved. Your ID is ${existing.complaint.complaintId}`,
      });
    }

    // 1. Check for rapid duplicate submission with identical text & flat in the last 5 minutes
    const fiveMinsAgo = new Date(Date.now() - 5 * 60 * 1000);
    const duplicateRecent = await ComplaintModel.findOne({
      flatNumber,
      originalText: text.trim(),
      createdAt: { $gte: fiveMinsAgo },
    }).lean();

    if (duplicateRecent) {
      return NextResponse.json({
        success: true,
        complaint: duplicateRecent,
        isIdempotent: true,
        message: `Identical complaint recently submitted from flat ${flatNumber}. Your ID is ${duplicateRecent.complaintId}`,
      });
    }

    // 2. Fetch recent open complaints in this wing for duplicate detection
    const recentWingComplaints = await getRecentWingComplaints(wing);

    // 3. Run AI Triage with 8-second timeout
    let triageResult;
    let needsManualTriage = false;
    try {
      const triagePromise = triageComplaint(
        text,
        wing,
        flatNumber,
        commonArea,
        recentWingComplaints
      );
      const timeoutPromise = new Promise<never>((_, reject) =>
        setTimeout(() => reject(new Error('AI triage timed out (>8s)')), 8000)
      );
      triageResult = await Promise.race([triagePromise, timeoutPromise]);
      if (typeof triageResult.confidence === 'number' && triageResult.confidence < 0.7) {
        needsManualTriage = true;
      }
    } catch (err) {
      console.error('Triage error, using manual fallback:', err);
      needsManualTriage = true;
      triageResult = {
        language: 'en' as const,
        translatedText: text,
        summary: text.slice(0, 60),
        category: confirmedCategory || ('other' as const),
        urgency: 'medium' as const,
        urgencyScore: 50,
        urgencyReason: 'AI triage timeout - flagged for manual review',
        isSafetyRisk: false,
        confidence: 0.4,
        aiSource: 'heuristic' as const,
        scoreFactors: ['AI service timed out — manual committee review requested'],
        location: commonArea || `Wing ${wing} Flat ${flatNumber}`,
        duplicateOfId: null,
        duplicateConfidence: 0,
        suggestedAssigneeRole: 'committee' as const,
        suggestedAction: 'Manual committee review',
      };
    }

    // 3. Generate sequential Complaint ID
    const allComplaints = await getAllComplaints();
    const nextSeq = allComplaints.length + 1;
    const complaintId = generateComplaintId(nextSeq);

    // 4. Calculate SLA Due Date
    const settings = await getSettings();
    const slaHoursMap = settings.slaHours || { critical: 2, high: 6, medium: 24, low: 72 };
    const urgencyKey = (triageResult.urgency || 'medium') as UrgencyLevel;
    const hours = slaHoursMap[urgencyKey] || 24;
    const slaDueAt = new Date(Date.now() + hours * 60 * 60 * 1000);

    // 5. Duplicate handling (honour resident's reportSeparately choice)
    let duplicateOf: string | null = null;
    if (triageResult.duplicateOfId && !reportSeparately) {
      const parent = await getComplaintByReadableId(triageResult.duplicateOfId);
      if (parent) {
        duplicateOf = parent.complaintId;
        // Bump parent report count and raise urgency if critical
        const newCount = (parent.reportCount || 1) + 1;
        const updates: Partial<typeof parent> = { reportCount: newCount };
        if (triageResult.isSafetyRisk && !parent.isSafetyRisk) {
          updates.isSafetyRisk = true;
          updates.urgency = 'critical';
          updates.urgencyScore = Math.max(parent.urgencyScore, 95);
        }
        await updateComplaint(parent.complaintId, updates);
        if (triageResult.isSafetyRisk && !parent.isSafetyRisk && !parent.escalatedAt && !parent.safetyEscalated) {
          try {
            await escalateSafetyRisk({
              complaintId: parent.complaintId,
              summary: parent.summary,
              category: parent.category,
              urgency: 'critical',
              urgencyScore: Math.max(parent.urgencyScore, 95),
              wing: parent.wing,
              flatNumber: parent.flatNumber,
              urgencyReason: `Duplicate report flagged safety hazard: ${triageResult.urgencyReason || 'Safety risk'}`,
              isSafetyRisk: true,
              safetyEscalated: parent.safetyEscalated,
              escalatedAt: parent.escalatedAt,
            });
          } catch (escErr) {
            console.error(`Parent safety escalation failed for ${parent.complaintId}:`, escErr);
          }
        }
      }
    }

    // Determine final category (honour confirmedCategory from resident)
    const finalCategory = confirmedCategory || triageResult.category || 'other';
    const isResidentOverride = Boolean(confirmedCategory && confirmedCategory !== triageResult.category);
    const shouldEscalateSafety = Boolean(
      triageResult.isSafetyRisk || triageResult.urgency === 'critical'
    );

    // 6. Create Complaint first so atomic safety-escalation claim finds the saved document
    let newComplaint = await createComplaint({
      complaintId,
      originalText: text,
      translatedText: triageResult.translatedText || text,
      language: triageResult.language || 'en',
      summary: triageResult.summary || text.slice(0, 50),
      category: finalCategory,
      urgency: triageResult.urgency || 'medium',
      urgencyScore: triageResult.urgencyScore || 50,
      urgencyReason: triageResult.urgencyReason || '',
      isSafetyRisk: triageResult.isSafetyRisk || false,
      status: 'new',
      wing,
      flatNumber,
      commonArea: commonArea || '',
      residentName,
      phone: phone || '',
      photoUrl: photoUrl || '',
      attachmentId: attachmentId || null,
      voiceTranscript: voiceTranscript || '',
      duplicateOf,
      reportCount: 1,
      assignedTo: null,
      needsManualTriage,
      aiConfidence: typeof triageResult.confidence === 'number' ? triageResult.confidence : null,
      aiSource: triageResult.aiSource || 'heuristic',
      safetyEscalated: false,
      escalatedAt: null,
      aiOverridden: isResidentOverride,
      originalAiCategory: isResidentOverride ? triageResult.category : undefined,
      overriddenBy: isResidentOverride ? 'Resident Confirmation' : undefined,
      slaDueAt,
      timeline: [
        {
          status: 'new',
          note: `Complaint submitted by ${residentName} (${flatNumber}). ${
            triageResult.aiSource === 'heuristic'
              ? 'Rule-based triage, AI unavailable.'
              : `AI triaged as ${triageResult.urgency.toUpperCase()} (${finalCategory}).`
          }${needsManualTriage ? ' Flagged for manual review.' : ''}`,
          by: needsManualTriage ? 'Resident (Manual Review Needed)' : 'Resident & Triage Engine',
          at: new Date(),
        },
      ],
      internalNotes: [],
    });

    // 6b. Trigger immediate idempotent safety escalation (never fails submission)
    if (shouldEscalateSafety) {
      try {
        const escalationOutcome = await escalateSafetyRisk({
          complaintId,
          summary: newComplaint.summary,
          category: finalCategory,
          urgency: newComplaint.urgency,
          urgencyScore: newComplaint.urgencyScore,
          wing,
          flatNumber,
          urgencyReason: triageResult.urgencyReason || 'Safety hazard detected',
          isSafetyRisk: Boolean(triageResult.isSafetyRisk),
          safetyEscalated: newComplaint.safetyEscalated,
          escalatedAt: newComplaint.escalatedAt,
        });
        if (escalationOutcome.escalated) {
          const updated = await updateComplaint(complaintId, {
            safetyEscalated: true,
            escalatedAt: escalationOutcome.escalatedAt || new Date(),
            timeline: [
              ...(newComplaint.timeline || []),
              {
                status: newComplaint.status,
                note: escalationOutcome.note,
                by: 'Safety Escalation Router',
                at: new Date(),
              },
            ],
          });
          if (updated) newComplaint = updated;
        }
      } catch (escErr) {
        console.error('Complaint submission safety escalation failed:', escErr);
      }
    }

    if (idempotencyKey) {
      idempotencyMap.set(idempotencyKey, {
        complaint: newComplaint,
        createdAt: Date.now(),
      });
    }

    const message = needsManualTriage
      ? `Saved. The committee will review it manually. Your ID is ${complaintId}`
      : `Complaint registered successfully. Your ID is ${complaintId}`;

    // Revalidate dashboard and public pages on complaint creation
    try {
      revalidatePath('/dashboard');
      revalidatePath('/');
    } catch {
      // ignore
    }

    return NextResponse.json({
      success: true,
      complaint: newComplaint,
      triage: triageResult,
      needsManualTriage,
      message,
    });
  } catch (err) {
    console.error('Submit complaint route error:', err);
    return NextResponse.json(
      { error: 'Failed to submit complaint. Please try again.' },
      { status: 500 }
    );
  }
}

export const dynamic = 'force-dynamic';
export const revalidate = 0;

export async function GET(req: NextRequest) {
  try {
    const session = getSessionFromRequest(req);
    if (!session) {
      return NextResponse.json(
        { error: 'Unauthorized: authentication required to list complaints' },
        { status: 401 }
      );
    }

    const { searchParams } = new URL(req.url);
    const scope = (searchParams.get('scope') as 'active' | 'resolved' | 'all') || 'active';
    const status = searchParams.get('status') || undefined;
    const category = searchParams.get('category') || undefined;
    const urgency = searchParams.get('urgency') || undefined;
    const wing = searchParams.get('wing') || undefined;
    const search = searchParams.get('search') || undefined;
    const includeArchived = searchParams.get('includeArchived') === 'true';

    const complaints = await getAllComplaints({
      scope,
      status,
      category,
      urgency,
      wing,
      search,
      includeArchived,
    });

    const outputComplaints = session.role === 'demo'
      ? complaints.map((c) => ({
          ...c,
          phone: maskPhoneNumber(c.phone),
        }))
      : complaints;

    return NextResponse.json({
      success: true,
      complaints: outputComplaints,
      count: outputComplaints.length,
      scope,
    });
  } catch (err) {
    console.error('Get complaints error:', err);
    return NextResponse.json({ error: 'Failed to retrieve complaints' }, { status: 500 });
  }
}
