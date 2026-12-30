import { NextResponse } from 'next/server';
import { KINDS, createItem, listItems, removeItem, updateItem } from '../../../lib/contentStore';

export const dynamic = 'force-dynamic';

// Fields the page may write, per kind.
const FIELDS = {
  post: ['title', 'type', 'format', 'date', 'time', 'status', 'gist', 'caption', 'images', 'link', 'label', 'reel', 'reelNote', 'sources', 'links', 'collab', 'holiday', 'createdBy'],
  comment: ['post', 'slide', 'x', 'y', 'area', 'text', 'status', 'reply', 'author'],
  check: ['title', 'who', 'why', 'ask', 'posts', 'spots', 'status', 'answer'],
  event: ['date', 'text'],
};
const DEFAULTS = {
  post: { title: '새 포스트', type: '', format: '사진', date: '', time: '', status: 'draft', gist: '', caption: '', images: [], link: '' },
  comment: { post: '', slide: null, x: null, y: null, area: 'post', text: '', status: 'open', reply: '', author: '' },
  check: { title: '', who: '우리', why: '', ask: '', posts: [], status: 'open', answer: '' },
  event: { date: '', text: '' },
};
const pick = (kind, body) => Object.fromEntries(FIELDS[kind].filter((k) => k in body).map((k) => [k, body[k]]));
const fail = (err) => {
  console.error('/api/content error:', err);
  return NextResponse.json({ error: err.message }, { status: err.status || 500 });
};

export async function GET() {
  try {
    return NextResponse.json({ items: await listItems() });
  } catch (err) {
    return fail(err);
  }
}

export async function POST(request) {
  try {
    const body = await request.json();
    const { kind } = body;
    const client = String(body.client || '').trim();
    if (!KINDS.includes(kind) || !client) return NextResponse.json({ error: 'kind and client are required' }, { status: 400 });
    const id = /^[\w-]{3,60}$/.test(body.id || '') ? body.id : `${kind[0]}${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
    const item = await createItem({ ...DEFAULTS[kind], ...pick(kind, body), id, kind, client, createdAt: body.createdAt || new Date().toISOString() });
    return NextResponse.json({ item });
  } catch (err) {
    return fail(err);
  }
}

export async function PATCH(request) {
  try {
    const { id, ...changes } = await request.json();
    const item = await updateItem(id, (cur) => pick(cur.kind, changes));
    return item ? NextResponse.json({ item }) : NextResponse.json({ error: 'not found' }, { status: 404 });
  } catch (err) {
    return fail(err);
  }
}

export async function DELETE(request) {
  try {
    const item = await removeItem(request.nextUrl.searchParams.get('id'));
    return item ? NextResponse.json({ ok: true }) : NextResponse.json({ error: 'not found' }, { status: 404 });
  } catch (err) {
    return fail(err);
  }
}
