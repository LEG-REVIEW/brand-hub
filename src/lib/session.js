// Shared by middleware (Edge) and API routes (Node), so Web Crypto only.
//
// Brand Hub has one team password. Its scrypt hash lives in the "Auth" tab of
// the Brand Hub sheet (lib/authStore.js). Signing in sets a signed cookie;
// changing the password changes the version, which signs everyone out.
export const COOKIE = 'brandhub_session';
export const SESSION_DAYS = 180;

// SHA-256 of the one-time setup token. The token itself is not in this repo,
// and it stops working as soon as a password is set.
export const SETUP_TOKEN_HASH = 'bb9f03d5f34b5adc80a8d1a0997538aadbda8978586880dea2b75ecec51c75a7';

const enc = new TextEncoder();
const hex = (buf) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');

function secret() {
  const s = process.env.GOOGLE_SERVICE_ACCOUNT_JSON;
  if (s) return s;
  if (process.env.NODE_ENV !== 'production') return 'local-development';
  throw new Error('GOOGLE_SERVICE_ACCOUNT_JSON is missing');
}
const key = () => crypto.subtle.importKey('raw', enc.encode(`brandhub-session|${secret()}`), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign', 'verify']);

export async function signSession(version) {
  const body = `${version}.${Date.now() + SESSION_DAYS * 864e5}`;
  return `${body}.${hex(await crypto.subtle.sign('HMAC', await key(), enc.encode(body)))}`;
}

// Returns the password version the session was signed with, or null.
export async function readSession(value) {
  const [version, expires, sig, extra] = (value || '').split('.');
  if (!version || !/^[0-9a-f]{64}$/.test(sig || '') || extra !== undefined || !(Number(expires) > Date.now())) return null;
  const bytes = Uint8Array.from(sig.match(/../g), (h) => parseInt(h, 16));
  return (await crypto.subtle.verify('HMAC', await key(), bytes, enc.encode(`${version}.${expires}`))) ? version : null;
}

export async function isSetupToken(token) {
  return !!token && hex(await crypto.subtle.digest('SHA-256', enc.encode(token))) === SETUP_TOKEN_HASH;
}
