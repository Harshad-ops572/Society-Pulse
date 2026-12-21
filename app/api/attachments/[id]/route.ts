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

    // Set immutable caching headers
    const headers = new Headers();
    headers.set('Content-Type', attachment.contentType || 'image/webp');
    headers.set('Content-Length', attachment.size.toString());
    headers.set('Cache-Control', 'public, max-age=31536000, immutable');
    headers.set('X-Content-Type-Options', 'nosniff');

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
