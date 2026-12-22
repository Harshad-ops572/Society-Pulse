import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { triageComplaint, heuristicTriage } from '@/lib/ai';
import { readJsonBody } from '@/lib/http';
import { checkRateLimitDurable, getClientIp } from '@/lib/rateLimit';
import { Language, translations } from '@/lib/i18n';

export const dynamic = 'force-dynamic';

const triageDemoSchema = z.object({
  text: z.string().min(3, 'TOO_SHORT').max(300, 'TOO_LONG'),
  lang: z.enum(['en', 'hi']).optional().default('en'),
});

function stripControlChars(raw: string): string {
  return raw.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '').trim();
}

/**
 * Extracts wing and/or flat number from free text when explicitly mentioned.
 * Returns empty strings when absent so callers never hallucinate a default wing/flat.
 */
function extractLocationFromText(text: string): { wing: string; flatNumber: string } {
  let wing = '';
  let flatNumber = '';

  const flatMatch = text.match(/\b(?:flat|room|apt)?\s*([A-D])\s*-\s*(\d{2,4})\b/i);
  if (flatMatch) {
    wing = flatMatch[1].toUpperCase();
    flatNumber = `${wing}-${flatMatch[2]}`;
    return { wing, flatNumber };
  }

  const wingBefore = text.match(/\b(?:wing|tower|block)\s*([A-D])\b/i);
  const wingAfter = text.match(/\b([A-D])\s*(?:wing|tower|block)\b/i);
  if (wingBefore) {
    wing = wingBefore[1].toUpperCase();
  } else if (wingAfter) {
    wing = wingAfter[1].toUpperCase();
  }

  const flatOnly = text.match(/\bflat\s*(\d{2,4})\b/i);
  if (flatOnly) {
    flatNumber = flatOnly[1];
  }

  return { wing, flatNumber };
}

export async function POST(req: NextRequest) {
  let lang: Language = 'en';

  try {
    const bodyResult = await readJsonBody(req, 4 * 1024);
    if (!bodyResult.ok) return bodyResult.response;
    const body = bodyResult.data as { text?: unknown; lang?: unknown };
    if (body.lang === 'hi' || body.lang === 'en') {
      lang = body.lang;
    }
    const t = translations[lang];

    // 1. Durable rate limiting (Upstash Redis REST when configured, in-memory fallback locally)
    const ip = getClientIp(req);
    const rl = await checkRateLimitDurable('triage_demo', ip, 5, 60 * 1000);

    if (!rl.allowed) {
      const retryAfter = Math.max(1, Math.ceil((rl.resetAt - Date.now()) / 1000));
      return NextResponse.json(
        {
          error: t.demoErrorRateLimit.replace('{seconds}', String(retryAfter)),
          errorCode: 'RATE_LIMITED',
          resetAt: rl.resetAt,
          retryAfter,
        },
        {
          status: 429,
          headers: { 'Retry-After': String(retryAfter) },
        }
      );
    }

    // 2. Validate input with Zod
    const parseResult = triageDemoSchema.safeParse(body);
    if (!parseResult.success) {
      const code = parseResult.error.issues[0]?.message;
      const errorCode =
        code === 'TOO_SHORT' ? 'TOO_SHORT' : code === 'TOO_LONG' ? 'TOO_LONG' : 'INVALID_INPUT';
      const errorMessage =
        errorCode === 'TOO_SHORT'
          ? t.demoErrorTooShort
          : errorCode === 'TOO_LONG'
          ? t.demoErrorTooLong
          : t.demoErrorInvalid;

      return NextResponse.json({ error: errorMessage, errorCode }, { status: 400 });
    }

    // Keep raw text free of "[sanitized]" tokens; prompt-level hardening happens inside triageComplaint
    const cleanText = stripControlChars(parseResult.data.text);
    const { wing, flatNumber } = extractLocationFromText(cleanText);

    // 3. Run triage (does NOT write to database)
    let isSample = false;
    let triageResult;

    const hasGeminiKey = Boolean(
      process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY.trim() !== ''
    );

    if (!hasGeminiKey) {
      triageResult = heuristicTriage(cleanText, wing, flatNumber);
      isSample = true;
    } else {
      try {
        triageResult = await triageComplaint(cleanText, wing, flatNumber);
        isSample = triageResult.aiSource === 'heuristic';
      } catch (geminiErr) {
        console.warn('Gemini triage demo failed, falling back to heuristics:', geminiErr);
        triageResult = heuristicTriage(cleanText, wing, flatNumber);
        isSample = true;
      }
    }

    return NextResponse.json({
      success: true,
      result: {
        language: triageResult.language,
        translatedText: triageResult.translatedText,
        summary: triageResult.summary,
        category: triageResult.category,
        urgency: triageResult.urgency,
        urgencyScore: triageResult.urgencyScore,
        urgencyReason: triageResult.urgencyReason,
        isSafetyRisk: triageResult.isSafetyRisk,
        confidence: triageResult.confidence,
        aiSource: triageResult.aiSource || (isSample ? 'heuristic' : 'gemini'),
        scoreFactors: triageResult.scoreFactors || [],
        suggestedAssigneeRole: triageResult.suggestedAssigneeRole,
        suggestedAction: triageResult.suggestedAction,
        isSample,
      },
    });
  } catch (err) {
    console.error('Triage demo endpoint error:', err);
    return NextResponse.json(
      { error: translations[lang].demoErrorServer, errorCode: 'SERVER_ERROR' },
      { status: 500 }
    );
  }
}
