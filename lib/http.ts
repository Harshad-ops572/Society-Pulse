import { NextRequest, NextResponse } from 'next/server';

export type ReadJsonResult =
  | { ok: true; data: unknown }
  | { ok: false; response: NextResponse };

/**
 * Safely reads and parses a JSON request body with a strict UTF-8 byte cap.
 * Rejects oversized payloads with 413 and malformed JSON with 400.
 */
export async function readJsonBody(
  req: NextRequest,
  maxBytes: number = 64 * 1024
): Promise<ReadJsonResult> {
  const contentLengthHeader = req.headers.get('content-length');
  if (contentLengthHeader) {
    const declaredLength = Number(contentLengthHeader);
    if (Number.isFinite(declaredLength) && declaredLength > maxBytes) {
      return {
        ok: false,
        response: NextResponse.json(
          { error: `Request payload exceeds maximum allowed size of ${Math.round(maxBytes / 1024)} KB.` },
          { status: 413 }
        ),
      };
    }
  }

  let raw: string;
  try {
    raw = await req.text();
  } catch {
    return {
      ok: false,
      response: NextResponse.json({ error: 'Unable to read request body.' }, { status: 400 }),
    };
  }

  if (Buffer.byteLength(raw, 'utf8') > maxBytes) {
    return {
      ok: false,
      response: NextResponse.json(
        { error: `Request payload exceeds maximum allowed size of ${Math.round(maxBytes / 1024)} KB.` },
        { status: 413 }
      ),
    };
  }

  if (!raw.trim()) {
    return { ok: true, data: {} };
  }

  try {
    return { ok: true, data: JSON.parse(raw) as unknown };
  } catch {
    return {
      ok: false,
      response: NextResponse.json({ error: 'Malformed JSON payload.' }, { status: 400 }),
    };
  }
}
