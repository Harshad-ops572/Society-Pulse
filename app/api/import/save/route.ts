import { NextRequest, NextResponse } from 'next/server';
import { getSessionFromRequest } from '@/lib/auth';
import { readJsonBody } from '@/lib/http';
import { connectDB } from '@/lib/db';
import ComplaintModel from '@/models/Complaint';
import { generateComplaintId } from '@/lib/utils';
import { maskPhoneNumbers } from '@/lib/whatsappParser';
import { heuristicTriage } from '@/lib/ai';
import { escalateSafetyRisk } from '@/lib/notifications';
import { z } from 'zod';
import { ComplaintCategory, UrgencyLevel, ComplaintStatus, TimelineEvent } from '@/types';
import mongoose from 'mongoose';

const ticketSchema = z.object({
  candidateId: z.string().min(1).max(40),
  summary: z.string().trim().min(3).max(200),
  originalText: z.string().trim().min(3).max(2000),
  category: z.enum(['water', 'lift', 'parking', 'noise', 'cleaning', 'electrical', 'security', 'other']),
  urgency: z.enum(['critical', 'high', 'medium', 'low']),
  urgencyScore: z.number().finite().min(0).max(100),
  wing: z.string().trim().min(1).max(40),
  flatNumber: z.string().trim().max(30).default('Common'),
  residentName: z.string().trim().max(80).default('Resident'),
  reportCount: z.number().int().min(1).max(500).default(1),
  /** Only treated as a suggestion unless the committee explicitly sets createAsResolved = true */
  likelyResolved: z.boolean().default(false),
  createAsResolved: z.boolean().optional().default(false),
  resolutionNote: z.string().max(300).optional(),
  isSafetyRisk: z.boolean().default(false),
  messages: z.array(z.string().max(2000)).max(200).default([]),
});

const saveBatchSchema = z.object({
  batchId: z.string().min(5).max(60),
  tickets: z.array(ticketSchema).min(1, 'At least one ticket must be selected').max(200),
});

const URGENCY_BOUNDS: Record<UrgencyLevel, { min: number; max: number }> = {
  critical: { min: 85, max: 100 },
  high: { min: 70, max: 84 },
  medium: { min: 40, max: 69 },
  low: { min: 0, max: 39 },
};

/**
 * Allocates a collision-safe contiguous range of complaint sequence numbers for a given year
 * using an atomic findOneAndUpdate counter document (does not alter Complaint schema).
 */
async function allocateComplaintSequences(year: number, count: number): Promise<number> {
  const db = mongoose.connection.db;
  if (!db) {
    // Fallback if db handle is unavailable
    return Math.floor(Date.now() % 100000);
  }

  const counters = db.collection<{ _id: string; seq: number }>('counters');
  const key = `complaint-${year}`;

  // Seed counter from highest existing SP-YYYY-NNNN if it does not exist yet
  const existingCounter = await counters.findOne({ _id: key });
  if (!existingCounter) {
    const latest = await ComplaintModel.find({
      complaintId: { $regex: `^SP-${year}-\\d+$` },
    })
      .select('complaintId')
      .sort({ complaintId: -1 })
      .limit(20)
      .lean();

    let maxSeq = 0;
    for (const doc of latest) {
      const m = doc.complaintId.match(/^SP-\d{4}-(\d+)$/);
      if (m) {
        const val = Number(m[1]);
        if (val > maxSeq) maxSeq = val;
      }
    }

    try {
      await counters.updateOne(
        { _id: key },
        { $setOnInsert: { seq: maxSeq } },
        { upsert: true }
      );
    } catch {
      // Another concurrent import may have initialised the counter first — proceed to atomic $inc
    }
  }

  const updated = await counters.findOneAndUpdate(
    { _id: key },
    { $inc: { seq: count } },
    { upsert: true, returnDocument: 'after' }
  );

  const endSeq = updated?.seq ?? count;
  return endSeq - count + 1;
}

export async function POST(req: NextRequest) {
  try {
    const session = getSessionFromRequest(req);
    if (!session) {
      return NextResponse.json({ error: 'Unauthorized. Committee login required.' }, { status: 401 });
    }

    const bodyResult = await readJsonBody(req, 512 * 1024);
    if (!bodyResult.ok) return bodyResult.response;
    const parsed = saveBatchSchema.safeParse(bodyResult.data);
    if (!parsed.success) {
      return NextResponse.json(
        { error: 'Validation failed', details: parsed.error.issues },
        { status: 400 }
      );
    }

    const conn = await connectDB();
    if (!conn) {
      return NextResponse.json(
        { error: 'Database unavailable. Please try again shortly.' },
        { status: 503 }
      );
    }

    const { batchId, tickets } = parsed.data;
    const now = new Date();
    const currentYear = now.getFullYear();

    let nextSeq = await allocateComplaintSequences(currentYear, tickets.length);
    const createdIds: string[] = [];

    for (const ticket of tickets) {
      // Mask any phone numbers before storing
      const safeOriginal = maskPhoneNumbers(ticket.originalText);
      const safeSummary = maskPhoneNumbers(ticket.summary);
      const safeResident = maskPhoneNumbers(ticket.residentName);
      const safeMessages = ticket.messages.map((m) => maskPhoneNumbers(m));

      // Server-side safety & urgency re-validation (do not blindly trust client fields)
      const serverCheck = heuristicTriage(
        safeOriginal,
        ticket.wing === 'Common/Unknown' ? '' : ticket.wing,
        ticket.flatNumber === 'Common' ? '' : ticket.flatNumber
      );

      const isSafetyRisk = Boolean(ticket.isSafetyRisk || serverCheck.isSafetyRisk);
      const finalUrgency: UrgencyLevel = isSafetyRisk ? 'critical' : ticket.urgency;
      const bounds = URGENCY_BOUNDS[finalUrgency];
      const finalUrgencyScore = Math.max(
        bounds.min,
        Math.min(bounds.max, Math.round(ticket.urgencyScore))
      );

      // Never auto-resolve safety-risk tickets; require explicit committee opt-in (createAsResolved)
      const saveAsResolved = !isSafetyRisk && Boolean(ticket.createAsResolved);
      const status: ComplaintStatus = saveAsResolved ? 'resolved' : 'new';

      const slaHours =
        finalUrgency === 'critical'
          ? 2
          : finalUrgency === 'high'
          ? 8
          : finalUrgency === 'medium'
          ? 24
          : 48;
      const slaDueAt = new Date(now.getTime() + slaHours * 60 * 60 * 1000);

      const timeline: TimelineEvent[] = [
        {
          status: 'new',
          note: `Batch imported from WhatsApp chat export (${safeMessages.length || ticket.reportCount} message(s))`,
          by: `${session.name} (${session.role})`,
          at: now,
        },
      ];

      if (saveAsResolved) {
        timeline.push({
          status: 'resolved',
          note: ticket.resolutionNote
            ? maskPhoneNumbers(ticket.resolutionNote)
            : 'Committee marked as resolved during import review.',
          by: `${session.name} (${session.role})`,
          at: new Date(now.getTime() + 1000),
        });
      }

      // Retry once if a rare duplicate complaintId collision occurs
      let createdDoc = null;
      for (let attempt = 0; attempt < 2; attempt += 1) {
        const candidateId = generateComplaintId(nextSeq++, currentYear);
        try {
          createdDoc = await ComplaintModel.create({
            complaintId: candidateId,
            originalText: safeOriginal,
            translatedText: safeSummary,
            language: serverCheck.language,
            summary: safeSummary,
            category: ticket.category as ComplaintCategory,
            urgency: finalUrgency,
            urgencyScore: finalUrgencyScore,
            urgencyReason: `Imported from WhatsApp thread (${ticket.reportCount} related message(s)).`,
            isSafetyRisk,
            status,
            wing: ticket.wing,
            flatNumber: ticket.flatNumber,
            residentName: safeResident,
            phone: '',
            reportCount: ticket.reportCount,
            needsManualTriage: false,
            aiSource: 'heuristic',
            aiOverridden: false,
            slaDueAt,
            resolvedAt: saveAsResolved ? now : null,
            isDemo: session.role === 'demo',
            importBatchId: batchId,
            timeline,
            internalNotes: safeMessages.map((m) => ({
              note: m,
              author: 'WhatsApp Export',
              createdAt: now,
            })),
          });
          break;
        } catch (createErr) {
          const isDupKey =
            typeof createErr === 'object' &&
            createErr !== null &&
            'code' in createErr &&
            (createErr as { code?: number }).code === 11000;
          if (!isDupKey || attempt === 1) throw createErr;
          nextSeq = await allocateComplaintSequences(currentYear, 1);
        }
      }

      if (createdDoc) {
        createdIds.push(createdDoc.complaintId);

        if ((isSafetyRisk || finalUrgency === 'critical') && status !== 'resolved') {
          try {
            const escalationOutcome = await escalateSafetyRisk({
              complaintId: createdDoc.complaintId,
              summary: createdDoc.summary,
              category: createdDoc.category,
              urgency: createdDoc.urgency,
              urgencyScore: createdDoc.urgencyScore,
              wing: createdDoc.wing,
              flatNumber: createdDoc.flatNumber,
              urgencyReason:
                createdDoc.urgencyReason ||
                'Critical or safety hazard detected during WhatsApp import',
              isSafetyRisk: createdDoc.isSafetyRisk,
              safetyEscalated: createdDoc.safetyEscalated,
              escalatedAt: createdDoc.escalatedAt,
            });
            if (escalationOutcome.escalated) {
              await ComplaintModel.updateOne(
                { complaintId: createdDoc.complaintId },
                {
                  $set: {
                    safetyEscalated: true,
                    escalatedAt: escalationOutcome.escalatedAt || new Date(),
                  },
                  $push: {
                    timeline: {
                      status: createdDoc.status,
                      note: escalationOutcome.note,
                      by: 'Safety Escalation Router',
                      at: new Date(),
                    },
                  },
                }
              );
            }
          } catch (escErr) {
            console.error(
              `WhatsApp import safety escalation failed for ${createdDoc.complaintId}:`,
              escErr
            );
          }
        }
      }
    }

    return NextResponse.json({
      success: true,
      batchId,
      importedCount: createdIds.length,
      complaintIds: createdIds,
    });
  } catch (err) {
    console.error('Save WhatsApp import error:', err);
    return NextResponse.json({ error: 'Failed to save imported complaints' }, { status: 500 });
  }
}
