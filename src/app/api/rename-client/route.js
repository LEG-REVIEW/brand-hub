import { google } from 'googleapis';
import { NextResponse } from 'next/server';
import { getAuth, getAllTasks, RANGE } from '../../../lib/tasksSheet';
import { syncTaskToCalendars } from '../../../lib/googleCalendar';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

// One-off: renames a client on every task (the client is free text on each task row).
// Matches case-insensitively and ignores extra spaces. Only the client cell (B) is written.
//   /api/rename-client?key=CALENDAR_SECRET&from=Ying ma RMT&to=Ying Ma TCM            -> dry run
//   /api/rename-client?key=CALENDAR_SECRET&from=Ying ma RMT&to=Ying Ma TCM&apply=1    -> do it
const norm = (s) => String(s || '').replace(/\s+/g, ' ').trim().toLowerCase();

export async function GET(request) {
  const { searchParams } = new URL(request.url);
  if (!process.env.CALENDAR_SECRET || searchParams.get('key') !== process.env.CALENDAR_SECRET) {
    return new NextResponse('Unauthorized', { status: 401 });
  }
  const from = searchParams.get('from') || '';
  const to = (searchParams.get('to') || '').replace(/\s+/g, ' ').trim();
  if (!from.trim() || !to) return NextResponse.json({ error: 'from and to are required' }, { status: 400 });

  const sheets = google.sheets({ version: 'v4', auth: getAuth() });
  const res = await sheets.spreadsheets.values.get({ spreadsheetId: process.env.BRAND_HUB_SHEET_ID, range: RANGE });
  const matches = (res.data.values || [])
    .map((row, i) => ({ row, rowIndex: i + 2 }))
    .filter(({ row }) => row[0] && norm(row[1]) === norm(from) && row[1] !== to)
    .map(({ row, rowIndex }) => ({ rowIndex, id: row[0], client: row[1], taskTitle: row[2], status: row[4] || 'not_started' }));

  if (!searchParams.get('apply')) {
    return NextResponse.json({ dryRun: true, from, to, count: matches.length, tasks: matches });
  }

  if (matches.length) {
    await sheets.spreadsheets.values.batchUpdate({
      spreadsheetId: process.env.BRAND_HUB_SHEET_ID,
      requestBody: {
        valueInputOption: 'USER_ENTERED',
        data: matches.map((t) => ({ range: `Tasks!B${t.rowIndex}`, values: [[to]] })),
      },
    });
    // Calendar event titles contain the client name — refresh them.
    const ids = new Set(matches.map((t) => t.id));
    for (const t of (await getAllTasks()).filter((t) => ids.has(t.id))) {
      await syncTaskToCalendars(t);
      await new Promise((r) => setTimeout(r, 250));
    }
  }
  return NextResponse.json({ applied: true, from, to, count: matches.length });
}
