import { NextResponse } from 'next/server';
import { COOKIE, isSetupToken, readSession } from './lib/session';

// Everything needs the team password except:
// - the sign-in pages and their API
// - endpoints called by machines, which check their own secret (Vercel cron,
//   Telegram, Google Calendar feeds and the maintenance links)
const OPEN = /^\/(login|password|api\/(auth|cron|calendar|calendar-sync|telegram\/webhook|remove-member|rename-client|migrate-needs-changes))(\/|$)/;

// Until the first password is set, Brand Hub stays open as it was before, but
// the content pages are locked.
const isContent = (url) => /^\/(content|calendar|api\/content)(\/|$)/.test(url.pathname) || (url.pathname === '/api/photo' && !(url.searchParams.get('pathname') || '').startsWith('telegram/'));

let cached = null;
async function status(origin) {
  if (cached && Date.now() - cached.at < 60000) return cached;
  try {
    const res = await fetch(`${origin}/api/auth/status`, { cache: 'no-store' });
    if (!res.ok) throw new Error(String(res.status));
    cached = { ...(await res.json()), at: Date.now() };
  } catch (err) {
    console.error('auth status unavailable:', err);
    if (!cached) return null;
  }
  return cached;
}

export async function middleware(request) {
  const url = request.nextUrl;
  if (OPEN.test(url.pathname)) return NextResponse.next();

  const version = await readSession(request.cookies.get(COOKIE)?.value);
  let state = await status(url.origin);
  // A fresh sign-in can carry a newer version than the cached one.
  if (version && state && state.version !== version) {
    cached = null;
    state = await status(url.origin);
  }
  if (version && (!state || state.version === version)) return NextResponse.next();
  if (state && !state.set && (!isContent(url) || (await isSetupToken(request.headers.get('x-setup-token'))))) return NextResponse.next();

  if (url.pathname.startsWith('/api/') || url.pathname.startsWith('/_next/')) return NextResponse.json({ error: '로그인이 필요해요' }, { status: 401 });
  const to = new URL('/login', url.origin);
  if (url.pathname !== '/') to.searchParams.set('next', url.pathname + url.search);
  return NextResponse.redirect(to);
}

export const config = { matcher: ['/((?!_next/static/|favicon.ico$|manifest.json$).*)'] };
