import { google } from 'googleapis';
import { get, put } from '@vercel/blob';
import fs from 'fs/promises';
import path from 'path';
import { getAuth } from './tasksSheet';

// Storage for the /content page (posts, comments, checks, calendar events).
//
// Production: a "Content" tab in the Brand Hub sheet, one row per item, and
// images in the same Vercel Blob store the Telegram bot uses.
//   Columns: id | kind | client | json | updatedAt
// Deleted items keep their row with kind "deleted". That leaves no blank rows
// (blank rows break values.append) and makes an accidental delete recoverable.
//
// Local development without GOOGLE_SERVICE_ACCOUNT_JSON: files under
// .content-local/ (git-ignored), so the page can be tried without touching
// real data.

export const KINDS = ['post', 'comment', 'check', 'event'];
export const IS_LOCAL = !process.env.GOOGLE_SERVICE_ACCOUNT_JSON && process.env.NODE_ENV !== 'production';

const SHEET_ID = process.env.BRAND_HUB_SHEET_ID;
const TAB = 'Content';
const LOCAL_DIR = path.join(process.cwd(), '.content-local');
const LOCAL_DB = path.join(LOCAL_DIR, 'db.json');

const toRow = (it) => {
  const { id, kind, client, updatedAt, ...rest } = it;
  return [id, kind, client || '', JSON.stringify(rest), updatedAt];
};
const fromRow = (r) => {
  try {
    return { ...JSON.parse(r[3] || '{}'), id: r[0], kind: r[1], client: r[2] || '', updatedAt: r[4] || '' };
  } catch {
    return null;
  }
};

// ── Local files ───────────────────────────────────────────────────────────
let localLock = Promise.resolve();
function locked(fn) {
  const run = localLock.then(fn, fn);
  localLock = run.catch(() => {});
  return run;
}
async function readLocal() {
  try {
    return JSON.parse(await fs.readFile(LOCAL_DB, 'utf8'));
  } catch {
    return [];
  }
}
async function writeLocal(items) {
  await fs.mkdir(LOCAL_DIR, { recursive: true });
  await fs.writeFile(`${LOCAL_DB}.tmp`, JSON.stringify(items, null, 1));
  await fs.rename(`${LOCAL_DB}.tmp`, LOCAL_DB);
}

// ── Google Sheet ──────────────────────────────────────────────────────────
let tabReady = false;
async function sheetsClient() {
  const sheets = google.sheets({ version: 'v4', auth: getAuth() });
  if (!tabReady) {
    const meta = await sheets.spreadsheets.get({ spreadsheetId: SHEET_ID, fields: 'sheets.properties.title' });
    if (!(meta.data.sheets || []).some((s) => s.properties.title === TAB)) {
      await sheets.spreadsheets.batchUpdate({
        spreadsheetId: SHEET_ID,
        requestBody: { requests: [{ addSheet: { properties: { title: TAB } } }] },
      });
      await sheets.spreadsheets.values.update({
        spreadsheetId: SHEET_ID,
        range: `${TAB}!A1:E1`,
        valueInputOption: 'RAW',
        requestBody: { values: [['id', 'kind', 'client', 'json', 'updatedAt']] },
      });
    }
    tabReady = true;
  }
  return sheets;
}
async function readRows(sheets) {
  const res = await sheets.spreadsheets.values.get({ spreadsheetId: SHEET_ID, range: `${TAB}!A2:E` });
  return res.data.values || [];
}

// ── Items ─────────────────────────────────────────────────────────────────
export async function listItems() {
  const all = IS_LOCAL ? await readLocal() : (await readRows(await sheetsClient())).map(fromRow);
  return all.filter((i) => i && i.id && KINDS.includes(i.kind));
}

export async function createItem(item) {
  const full = { ...item, updatedAt: new Date().toISOString() };
  if (IS_LOCAL) {
    return locked(async () => {
      const all = await readLocal();
      if (all.some((i) => i.id === full.id)) throw Object.assign(new Error('already exists'), { status: 409 });
      await writeLocal([...all, full]);
      return full;
    });
  }
  const sheets = await sheetsClient();
  if ((await readRows(sheets)).some((r) => r[0] === full.id)) throw Object.assign(new Error('already exists'), { status: 409 });
  await sheets.spreadsheets.values.append({
    spreadsheetId: SHEET_ID,
    range: `${TAB}!A1:E1`,
    valueInputOption: 'RAW',
    insertDataOption: 'INSERT_ROWS',
    requestBody: { values: [toRow(full)] },
  });
  return full;
}

// change: (current) => fields to merge. Runs on the freshest copy of the row.
export async function updateItem(id, change) {
  const apply = (cur) => ({ ...cur, ...change(cur), id: cur.id, client: cur.client, updatedAt: new Date().toISOString() });
  if (IS_LOCAL) {
    return locked(async () => {
      const all = await readLocal();
      const i = all.findIndex((x) => x.id === id && KINDS.includes(x.kind));
      if (i < 0) return null;
      all[i] = apply(all[i]);
      await writeLocal(all);
      return all[i];
    });
  }
  const sheets = await sheetsClient();
  const rows = await readRows(sheets);
  const i = rows.findIndex((r) => r[0] === id && KINDS.includes(r[1]));
  const cur = i >= 0 && fromRow(rows[i]);
  if (!cur) return null;
  const next = apply(cur);
  await sheets.spreadsheets.values.update({
    spreadsheetId: SHEET_ID,
    range: `${TAB}!A${i + 2}:E${i + 2}`,
    valueInputOption: 'RAW',
    requestBody: { values: [toRow(next)] },
  });
  return next;
}

export const removeItem = (id) => updateItem(id, (cur) => ({ kind: 'deleted', deletedKind: cur.kind }));

// ── Images ────────────────────────────────────────────────────────────────
// Returns a "blob:..." reference (see lib/attachments.js).
export async function saveImage(name, buffer, contentType) {
  if (IS_LOCAL) {
    const file = path.join(LOCAL_DIR, name);
    await fs.mkdir(path.dirname(file), { recursive: true });
    await fs.writeFile(file, buffer);
    return `blob:p:${name}`;
  }
  try {
    const r = await put(name, buffer, { access: 'private', contentType, addRandomSuffix: false });
    return `blob:p:${r.pathname}`;
  } catch (err) {
    const r = await put(name, buffer, { access: 'public', contentType, addRandomSuffix: false });
    return `blob:u:${r.url}`;
  }
}

export async function readImage(pathname) {
  if (IS_LOCAL) {
    const file = path.join(LOCAL_DIR, pathname);
    if (!file.startsWith(LOCAL_DIR + path.sep)) return null;
    try {
      const types = { '.png': 'image/png', '.webp': 'image/webp' };
      return { body: await fs.readFile(file), contentType: types[path.extname(file)] || 'image/jpeg' };
    } catch {
      return null;
    }
  }
  const r = await get(pathname, { access: 'private' });
  return r && r.statusCode === 200 ? { body: r.stream, contentType: r.blob.contentType } : null;
}
