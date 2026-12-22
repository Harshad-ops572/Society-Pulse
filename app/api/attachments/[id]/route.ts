import { NextRequest, NextResponse } from 'next/server';
import { connectDB } from '@/lib/db';
import AttachmentModel from '@/models/Attachment';
import mongoose from 'mongoose';

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;

    if (!id || !mongoose.Types.ObjectId.isValid(id)) {
      return NextResponse.json({ error: 'Invalid attachment ID' }, { status: 400 });
    }

    await connectDB();
    const attachment = await AttachmentModel.findById(id).lean();

    if (!attachment || !attachment.data) {
      return NextResponse.json({ error: 'Attachment not found' }, { status: 404 });
    }

    // Allowlist safe image content types so stored attachments can never be served as executable content
    const SAFE_IMAGE_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);
    const contentType = SAFE_IMAGE_TYPES.has(attachment.contentType)
      ? attachment.contentType
      : 'application/octet-stream';

    // Set immutable caching & hardening headers
    const headers = new Headers();
    headers.set('Content-Type', contentType);
    headers.set('Content-Length', attachment.size.toString());
    headers.set('Cache-Control', 'public, max-age=31536000, immutable');
    headers.set('X-Content-Type-Options', 'nosniff');
    headers.set(
      'Content-Disposition',
      contentType === 'application/octet-stream' ? 'attachment' : 'inline'
    );

    const rawData = attachment.data as unknown;
    let bodyBytes: Uint8Array;
    if (Buffer.isBuffer(rawData)) {
      bodyBytes = new Uint8Array(rawData);
    } else if (rawData instanceof Uint8Array) {
      bodyBytes = rawData;
    } else if (rawData && typeof rawData === 'object' && 'buffer' in rawData) {
      const binaryLike = rawData as { buffer: Uint8Array | ArrayBuffer };
      bodyBytes =
        binaryLike.buffer instanceof Uint8Array
          ? binaryLike.buffer
          : new Uint8Array(binaryLike.buffer);
    } else {
      bodyBytes = new Uint8Array();
    }

    return new NextResponse(Buffer.from(bodyBytes), {
      status: 200,
      headers,
    });
  } catch (err) {
    console.error('Fetch attachment error:', err);
    return NextResponse.json({ error: 'Failed to retrieve attachment' }, { status: 500 });
  }
}
