import { NextResponse } from 'next/server';
import { readImage } from '../../../lib/contentStore';

// Streams a photo from the private Blob store (see lib/attachments.js).
// Only paths created by the Telegram bot (telegram/...) and the content page
// (content/...) can be read.
export const dynamic = 'force-dynamic';

const WIDTHS = ['256', '384'];

async function toBuffer(body) {
  return Buffer.isBuffer(body) ? body : Buffer.from(await new Response(body).arrayBuffer());
}

export async function GET(request) {
  const pathname = request.nextUrl.searchParams.get('pathname') || '';
  if (!/^(telegram|content)\//.test(pathname) || pathname.includes('..')) {
    return NextResponse.json({ error: 'Bad request' }, { status: 400 });
  }
  const width = request.nextUrl.searchParams.get('w');
  try {
    const image = await readImage(pathname);
    if (!image) return new NextResponse('Not found', { status: 404 });
    let { body, contentType } = image;
    if (WIDTHS.includes(width)) {
      const { default: sharp } = await import('sharp');
      body = await sharp(await toBuffer(body)).rotate().resize({ width: Number(width), withoutEnlargement: true }).webp({ quality: 72 }).toBuffer();
      contentType = 'image/webp';
    }
    return new NextResponse(body, {
      headers: {
        'Content-Type': contentType,
        'X-Content-Type-Options': 'nosniff',
        'Cache-Control': 'private, max-age=31536000, immutable',
      },
    });
  } catch (err) {
    console.error('GET /api/photo error:', err);
    return new NextResponse('Failed', { status: 500 });
  }
}
