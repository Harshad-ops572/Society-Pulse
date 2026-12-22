import { NextRequest, NextResponse } from 'next/server';
import { readJsonBody } from '@/lib/http';
import { checkRateLimitDurable, getClientIp, rateLimitExceededResponse } from '@/lib/rateLimit';
import { parseWhatsAppExportDetailed, maskPhoneNumbers } from '@/lib/whatsappParser';
import { triageChatMessages, UNKNOWN_WING } from '@/lib/chatTriage';
import { z } from 'zod';

export const dynamic = 'force-dynamic';

// Keep strict 3,000-character cap for public demo
const triageInputSchema = z
  .object({
    text: z.string().max(3000, 'Input exceeds maximum allowed limit of 3,000 characters').optional(),
    chatText: z.string().max(3000, 'Input exceeds maximum allowed limit of 3,000 characters').optional(),
    isSample: z.boolean().optional(),
  })
  .refine(
    (data) => (data.text?.trim()?.length ?? 0) >= 5 || (data.chatText?.trim()?.length ?? 0) >= 5,
    {
      message: 'Chat input must be at least 5 characters',
    }
  );

export interface PublicTriageTicket {
  id: string;
  title: string;
  category: 'water' | 'lift' | 'parking' | 'noise' | 'cleaning' | 'electrical' | 'security' | 'other';
  urgency: 'critical' | 'high' | 'medium' | 'low';
  urgencyScore: number;
  wing: string;
  reportsMerged: number;
  suggestedTeam: string;
  isSafetyRisk: boolean;
}

export async function POST(req: NextRequest) {
  try {
    // Keep strict IP rate limit (3 requests per minute) for public demo
    const ip = getClientIp(req);
    const rate = await checkRateLimitDurable('public_chat_triage', ip, 3, 60 * 1000);
    if (!rate.allowed) {
      return rateLimitExceededResponse(
        rate,
        'Rate limit exceeded. Live chat triage is limited to 3 requests per minute.',
        { 'X-RateLimit-Limit': '3' }
      );
    }

    const bodyResult = await readJsonBody(req, 16 * 1024);
    if (!bodyResult.ok) return bodyResult.response;
    const parseResult = triageInputSchema.safeParse(bodyResult.data);
    if (!parseResult.success) {
      return NextResponse.json(
        {
          error: 'Invalid input data',
          details: parseResult.error.issues.map((i) => i.message),
        },
        { status: 400 }
      );
    }

    const { isSample } = parseResult.data;
    const rawText = (parseResult.data.text || parseResult.data.chatText || '').trim();
    const maskedText = maskPhoneNumbers(rawText);

    // Parse WhatsApp format; for informal pasted lines without timestamps in the public sandbox,
    // fall back to treating each non-empty line as a message so the demo stays forgiving.
    const detailed = parseWhatsAppExportDetailed(maskedText);
    const messages =
      detailed.messages.length > 0
        ? detailed.messages
        : maskedText
            .split('\n')
            .map((l) => l.trim())
            .filter((l) => l.length > 0)
            .map((l, idx) => ({
              timestamp: 'Today',
              isoDate: null,
              sender: `Resident ${idx + 1}`,
              text: l,
            }));

    const result = await triageChatMessages(messages);

    const tickets: PublicTriageTicket[] = result.tickets.map((t, idx) => ({
      id: `SP-TICKET-${String(idx + 1).padStart(2, '0')}`,
      title: t.title,
      category: t.category,
      urgency: t.urgency,
      urgencyScore: t.urgencyScore,
      wing:
        t.wing === UNKNOWN_WING
          ? 'General'
          : /^[A-Z]$/.test(t.wing)
          ? `Wing ${t.wing}`
          : t.wing,
      reportsMerged: t.reportsMerged,
      suggestedTeam: t.suggestedTeam,
      isSafetyRisk: t.isSafetyRisk,
    }));

    const usedMockFallback = Boolean(isSample && result.aiSource === 'heuristic');

    return NextResponse.json({
      success: true,
      stats: {
        totalMessages: result.stats.totalMessages,
        ticketsCount: tickets.length,
        criticalCount: result.stats.criticalCount,
        duplicatesMerged: result.stats.duplicatesMerged,
      },
      tickets,
      aiSource: result.aiSource,
      isSampleResult: usedMockFallback,
    });
  } catch (err: unknown) {
    console.error('Public chat triage failed:', err);
    return NextResponse.json(
      { error: 'An unexpected error occurred during chat triage' },
      { status: 500 }
    );
  }
}
