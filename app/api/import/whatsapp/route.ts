import { NextRequest, NextResponse } from 'next/server';
import { getSessionFromRequest } from '@/lib/auth';
import { readJsonBody } from '@/lib/http';
import { maskPhoneNumbers, parseWhatsAppExportDetailed } from '@/lib/whatsappParser';
import { triageChatMessages, UNKNOWN_WING } from '@/lib/chatTriage';
import { connectDB } from '@/lib/db';
import ComplaintModel from '@/models/Complaint';
import { ComplaintCategory, UrgencyLevel } from '@/types';
import { z } from 'zod';

const MAX_IMPORT_BYTES = 200 * 1024; // 200 KB server-side limit
const DUPLICATE_LOOKBACK_MS = 7 * 24 * 60 * 60 * 1000; // 7 days

const importInputSchema = z.object({
  text: z.string().min(10, 'Chat text must contain at least 10 characters'),
});

export interface PossibleDuplicateInfo {
  complaintId: string;
  summary: string;
  status: string;
  createdAt: string;
}

export interface CandidateImportTicket {
  candidateId: string;
  summary: string;
  originalText: string;
  category: ComplaintCategory;
  urgency: UrgencyLevel;
  urgencyScore: number;
  wing: string;
  flatNumber: string;
  residentName: string;
  reportCount: number;
  likelyResolved: boolean;
  resolutionNote?: string;
  isSafetyRisk: boolean;
  messages: string[];
  firstTimestamp?: string | null;
  possibleDuplicate?: PossibleDuplicateInfo | null;
}

export async function POST(req: NextRequest) {
  try {
    const session = getSessionFromRequest(req);
    if (!session) {
      return NextResponse.json({ error: 'Unauthorized. Committee login required.' }, { status: 401 });
    }

    const bodyResult = await readJsonBody(req, 256 * 1024);
    if (!bodyResult.ok) return bodyResult.response;
    const body = bodyResult.data as { text?: unknown };
    const rawText = typeof body?.text === 'string' ? body.text : '';

    // 1. Strict 200 KB server-side byte limit checked BEFORE parsing
    if (Buffer.byteLength(rawText, 'utf8') > MAX_IMPORT_BYTES) {
      return NextResponse.json(
        {
          error:
            'Chat export exceeds the 200 KB limit. Please export a shorter date range from WhatsApp.',
        },
        { status: 413 }
      );
    }

    const parsedInput = importInputSchema.safeParse(body);
    if (!parsedInput.success) {
      return NextResponse.json(
        { error: 'Invalid input', details: parsedInput.error.issues },
        { status: 400 }
      );
    }

    // 2. Parse and normalise export (fall back to line-by-line plain messages if no WhatsApp timestamps exist,
    //    matching the public triage sandbox so copied/pasted chat messages work in demo & committee mode).
    const maskedText = maskPhoneNumbers(parsedInput.data.text);
    const parsedExport = parseWhatsAppExportDetailed(maskedText);
    if (parsedExport.error === 'empty') {
      return NextResponse.json(
        { error: 'Chat export is empty. Please paste or upload a WhatsApp .txt export.' },
        { status: 400 }
      );
    }

    let messagesToTriage = parsedExport.messages;
    let parseMode: 'whatsapp' | 'plain_lines' = 'whatsapp';

    if (parsedExport.error === 'unparseable') {
      const plainLines = maskedText
        .split(/\r?\n/)
        .map((l) => l.trim())
        .filter((l) => l.length >= 3);

      if (plainLines.length === 0) {
        return NextResponse.json(
          {
            error:
              'Could not recognise WhatsApp message timestamps or readable messages in this text. Please export using WhatsApp → More → Export chat → Without media, or paste one complaint per line.',
          },
          { status: 400 }
        );
      }

      parseMode = 'plain_lines';
      messagesToTriage = plainLines.map((line, idx) => {
        const colonIdx = line.indexOf(':');
        const hasSender = colonIdx > 0 && colonIdx <= 40 && !line.slice(0, colonIdx).includes('http');
        const sender = hasSender ? line.slice(0, colonIdx).trim() : `Resident ${idx + 1}`;
        const text = hasSender ? line.slice(colonIdx + 1).trim() : line;
        return {
          timestamp: 'Pasted',
          isoDate: null,
          sender: sender || `Resident ${idx + 1}`,
          text: text || line,
        };
      });
    } else if (messagesToTriage.length === 0) {
      return NextResponse.json(
        {
          error: `Found ${parsedExport.totalLinesMatched} line(s), but all were system notices or media placeholders. No resident messages to triage.`,
        },
        { status: 400 }
      );
    }

    // 3. Run shared triage engine (Gemini + Zod when configured, heuristic 24h clustering fallback)
    const result = await triageChatMessages(messagesToTriage);

    // 4. Read-only duplicate warning check against existing OPEN ('new' or 'in_progress') complaints
    //    of the same category + wing created in the last 7 days. Never modifies existing data.
    const recentOpenByKey = new Map<string, PossibleDuplicateInfo>();
    try {
      const conn = await connectDB();
      if (conn) {
        const sevenDaysAgo = new Date(Date.now() - DUPLICATE_LOOKBACK_MS);
        const existingOpen = await ComplaintModel.find({
          status: { $in: ['new', 'in_progress'] },
          archivedAt: null,
          createdAt: { $gte: sevenDaysAgo },
        })
          .select('complaintId category wing summary status createdAt')
          .sort({ createdAt: -1 })
          .lean();

        for (const doc of existingOpen) {
          const key = `${doc.category}|${(doc.wing || '').toUpperCase()}`;
          if (!recentOpenByKey.has(key)) {
            recentOpenByKey.set(key, {
              complaintId: doc.complaintId,
              summary: doc.summary,
              status: doc.status,
              createdAt:
                doc.createdAt instanceof Date
                  ? doc.createdAt.toISOString()
                  : String(doc.createdAt),
            });
          }
        }
      }
    } catch (dupErr) {
      console.warn('Read-only duplicate lookup skipped due to error:', dupErr);
    }

    const candidates: CandidateImportTicket[] = result.tickets.map((t, i) => {
      const lookupKey = `${t.category}|${t.wing.toUpperCase()}`;
      const possibleDuplicate =
        t.wing !== UNKNOWN_WING && recentOpenByKey.has(lookupKey)
          ? recentOpenByKey.get(lookupKey)!
          : null;

      return {
        candidateId: `CAND-${String(i + 1).padStart(3, '0')}`,
        summary: t.title,
        originalText: t.originalText,
        category: t.category,
        urgency: t.urgency,
        urgencyScore: t.urgencyScore,
        wing: t.wing,
        flatNumber: t.flatNumber,
        residentName: t.residentName,
        reportCount: t.reportsMerged,
        likelyResolved: t.likelyResolved,
        resolutionNote: t.resolutionNote,
        isSafetyRisk: t.isSafetyRisk,
        messages: t.messages,
        firstTimestamp: t.firstTimestamp,
        possibleDuplicate,
      };
    });

    const possibleDuplicatesCount = candidates.filter((c) => Boolean(c.possibleDuplicate)).length;

    return NextResponse.json({
      success: true,
      aiSource: result.aiSource,
      parseMode,
      stats: {
        totalMessages: result.stats.totalMessages,
        noiseSkipped: result.stats.noiseSkipped + parsedExport.systemLinesSkipped,
        complaintsFound: candidates.length,
        possibleDuplicatesCount,
        criticalCount: result.stats.criticalCount,
        duplicatesMerged: result.stats.duplicatesMerged,
      },
      candidates,
    });
  } catch (err) {
    console.error('WhatsApp chat import error:', err);
    return NextResponse.json({ error: 'Failed to process WhatsApp chat import' }, { status: 500 });
  }
}
