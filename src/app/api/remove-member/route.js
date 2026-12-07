import { google } from 'googleapis';
import { NextResponse } from 'next/server';
import { getAuth, getAllTasks, vancouverDate, RANGE } from '../../../lib/tasksSheet';
import { parseAssignees } from '../../../lib/teamMembers';
import { syncTaskToCalendars } from '../../../lib/googleCalendar';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

// One-off cleanup when someone leaves the team (after removing them from
// teamMembers.js):
//   - tasks assigned ONLY to them  -> status "archived"
//   - tasks they share with others -> they're removed from the assignees (task stays active)
//   - completed tasks are left alone unless &includeCompleted=1
// Writes only the status (E), assignedTo (L) and statusChangedAt (Q) cells.
//   /api/remove-member?key=CALENDAR_SECRET&name=경민             -> dry run (list only)
//   /api/remove-member?key=CALENDAR_SECRET&name=경민&apply=1     -> do it
export async function GET(request) {
  const { searchParams } = new URL(request.url);
  if (!process.env.CALENDAR_SECRET || searchParams.get('key') !== process.env.CALENDAR_SECRET) {
    return new NextResponse('Unauthorized', { status: 401 });
  }
  const name = (searchParams.get('name') || '').trim();
  if (!name) return NextResponse.json({ error: 'name is required' }, { status: 400 });
  const includeCompleted = !!searchParams.get('includeCompleted');

  const sheets = google.sheets({ version: 'v4', auth: getAuth() });
  const res = await sheets.spreadsheets.values.get({ spreadsheetId: process.env.BRAND_HUB_SHEET_ID, range: RANGE });
  const rows = res.data.values || [];

  const toArchive = [];
  const toUnassign = [];
  const skippedCompleted = [];
  rows.forEach((row, i) => {
    if (!row[0]) return;
    const assignees = parseAssignees(row[11]);
    if (!assignees.includes(name)) return;
    const info = { rowIndex: i + 2, id: row[0], client: row[1], taskTitle: row[2], status: row[4] || 'not_started', assignedTo: row[11] || '' };
    if (row[4] === 'archived') return; // already archived
    const others = assignees.filter((n) => n !== name);
    if (others.length) {
      toUnassign.push({ ...info, newAssignedTo: others.join(', ') });
    } else if (row[4] === 'completed' && !includeCompleted) {
      skippedCompleted.push(info);
    } else {
      toArchive.push(info);
    }
  });

  const summary = {
    name,
    archive: toArchive.length,
    unassignOnly: toUnassign.length,
    completedLeftAlone: skippedCompleted.length,
  };

  if (!searchParams.get('apply')) {
    return NextResponse.json({ dryRun: true, ...summary, toArchive, toUnassign });
  }

  const today = vancouverDate();
  const data = [
    ...toArchive.flatMap((t) => [
      { range: `Tasks!E${t.rowIndex}`, values: [['archived']] },
      { range: `Tasks!Q${t.rowIndex}`, values: [[today]] },
    ]),
    ...toUnassign.map((t) => ({ range: `Tasks!L${t.rowIndex}`, values: [[t.newAssignedTo]] })),
  ];
  if (data.length) {
    await sheets.spreadsheets.values.batchUpdate({
      spreadsheetId: process.env.BRAND_HUB_SHEET_ID,
      requestBody: { valueInputOption: 'USER_ENTERED', data },
    });
  }

  // Keep Google Calendars in step (archived tasks leave the calendar).
  const ids = new Set([...toArchive, ...toUnassign].map((t) => t.id));
  const fresh = await getAllTasks();
  for (const t of fresh.filter((t) => ids.has(t.id))) {
    await syncTaskToCalendars(t);
    await new Promise((r) => setTimeout(r, 250));
  }
  return NextResponse.json({ applied: true, ...summary });
}
