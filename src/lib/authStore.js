import { google } from 'googleapis';
import { randomBytes, scrypt, timingSafeEqual } from 'crypto';
import { promisify } from 'util';
import fs from 'fs/promises';
import path from 'path';
import { getAuth } from './tasksSheet';
import { IS_LOCAL } from './contentStore';

// The team password: { salt, hash, version } as JSON in Auth!A2 of the Brand
// Hub sheet (.content-local/auth.json in local development).
const SHEET_ID = process.env.BRAND_HUB_SHEET_ID;
const TAB = 'Auth';
const LOCAL = path.join(process.cwd(), '.content-local', 'auth.json');
const kdf = promisify(scrypt);

export async function readAuth() {
  if (IS_LOCAL) {
    try {
      return JSON.parse(await fs.readFile(LOCAL, 'utf8'));
    } catch (err) {
      if (err.code === 'ENOENT') return null;
      throw err;
    }
  }
  const sheets = google.sheets({ version: 'v4', auth: getAuth() });
  const meta = await sheets.spreadsheets.get({ spreadsheetId: SHEET_ID, fields: 'sheets.properties.title' });
  if (!(meta.data.sheets || []).some((s) => s.properties.title === TAB)) return null;
  const res = await sheets.spreadsheets.values.get({ spreadsheetId: SHEET_ID, range: `${TAB}!A2` });
  const raw = res.data.values?.[0]?.[0];
  return raw ? JSON.parse(raw) : null;
}

export async function setPassword(password) {
  const salt = randomBytes(16).toString('hex');
  const record = { salt, hash: (await kdf(password, salt, 32)).toString('hex'), version: randomBytes(6).toString('hex') };
  if (IS_LOCAL) {
    await fs.mkdir(path.dirname(LOCAL), { recursive: true });
    await fs.writeFile(LOCAL, JSON.stringify(record));
    return record;
  }
  const sheets = google.sheets({ version: 'v4', auth: getAuth() });
  const meta = await sheets.spreadsheets.get({ spreadsheetId: SHEET_ID, fields: 'sheets.properties.title' });
  if (!(meta.data.sheets || []).some((s) => s.properties.title === TAB)) {
    await sheets.spreadsheets.batchUpdate({ spreadsheetId: SHEET_ID, requestBody: { requests: [{ addSheet: { properties: { title: TAB, hidden: true } } }] } });
  }
  await sheets.spreadsheets.values.update({
    spreadsheetId: SHEET_ID,
    range: `${TAB}!A1:A2`,
    valueInputOption: 'RAW',
    requestBody: { values: [['Brand Hub password (encrypted, do not edit)'], [JSON.stringify(record)]] },
  });
  return record;
}

export async function checkPassword(record, password) {
  const got = await kdf(String(password || ''), record.salt, 32);
  return timingSafeEqual(got, Buffer.from(record.hash, 'hex'));
}

// Slows down guessing: 10 wrong tries per address in 10 minutes (per server
// instance), on top of the slow hash.
const tries = new Map();
export function tooMany(request) {
  const list = recent(request);
  return list.length >= 10;
}
export function countFailure(request) {
  if (tries.size > 5000) tries.clear();
  tries.set(address(request), [...recent(request), Date.now()]);
}
const address = (request) => (request.headers.get('x-forwarded-for') || '').split(',')[0].trim() || 'unknown';
const recent = (request) => (tries.get(address(request)) || []).filter((t) => t > Date.now() - 6e5);
