import { NextResponse } from 'next/server';
import { COOKIE, SESSION_DAYS, signSession } from './session';

export async function signedIn(version) {
  const res = NextResponse.json({ ok: true });
  res.cookies.set(COOKIE, await signSession(version), {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge: SESSION_DAYS * 86400,
  });
  return res;
}
