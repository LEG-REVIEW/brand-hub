import { NextResponse } from 'next/server';
import { saveImage } from '../../../../lib/contentStore';

export const dynamic = 'force-dynamic';

// Body: the raw image. The page shrinks images before sending, because Vercel
// rejects request bodies over 4.5 MB.
const EXT = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' };

export async function POST(request) {
  try {
    const type = (request.headers.get('content-type') || '').split(';')[0];
    if (!EXT[type]) return NextResponse.json({ error: 'JPG, PNG, WEBP만 올릴 수 있어요' }, { status: 415 });
    const buffer = Buffer.from(await request.arrayBuffer());
    if (!buffer.length || buffer.length > 4.4 * 1024 * 1024) return NextResponse.json({ error: '파일이 비어 있거나 너무 커요' }, { status: 413 });
    const client = (request.nextUrl.searchParams.get('client') || '').replace(/[^\w-]/g, '').slice(0, 40) || 'etc';
    const name = `content/${client}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${EXT[type]}`;
    return NextResponse.json({ ref: await saveImage(name, buffer, type) });
  } catch (err) {
    console.error('POST /api/content/upload error:', err);
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}
