import { resetDb } from '@/db/__tests__/memoryDb';
import { query, save } from '@/db/db';
import { loadSampleData } from '@/db/sample';
import { allTime, loadLedger } from '@/features/money/balance';

import { merge } from '../merge';
import { buildSnapshot, parseSnapshot } from '../snapshot';
import { dbStore } from '../store';

// vi.mock is hoisted above static imports, hence the dynamic import; the real migrations run behind the same contract as db.ts.
vi.mock('@/db/db', async () => (await import('@/db/__tests__/memoryDb')).dbMock);

/** Backup file text as Settings → Back up writes it. */
async function exportText() {
  const store = dbStore();
  return JSON.stringify(buildSnapshot(await store.readAll(), store.deviceId, store.deviceName, '2026-12-04T10:00:00.000Z'));
}

/** Settings → Restore backup into an empty database: preview the merge, apply it. */
async function restore(text: string) {
  const store = dbStore();
  const snapshot = parseSnapshot(text);
  const r = merge(await store.readAll(), snapshot.tables);
  await store.apply(r.changes, r.maxStamp);
  return r.count;
}

test('export → wipe → restore gives back every value, and the money screens read the same', async () => {
  resetDb();
  await loadSampleData();
  // What a teacher adds on top of the sample: block lessons, an awkward note, a score, a deleted payment, a typed rate of 0.
  const own = await save('students', { name: 'Zoë "Z" O\'Neil, Jr.', subject: 'ÜĞİŞ ıöç', rate_cents: 0, notes: 'line1\nline2 — ünïcödé 🎻', avatar: '{"v":1,"skin":3}' });
  await save('lessons', { id: 'l-block', date: '2026-12-02', start_time: '16:00', duration_min: 80, student_id: own, status: 'done', billable: 1, rate_cents: 2550, lesson_count: 2, event_key: 'slot-x:2026-12-02', topic: 'Tüm "ünite"' });
  const grp = await save('groups', { name: 'Pair', rate_cents: 2000, billing: 'per_student' });
  await save('lessons', { id: 'l-grp', date: '2026-12-03', duration_min: 60, group_id: grp, status: 'done', billable: 1, rate_cents: 2000, billing: 'group' }); // logged while the group billed as a whole
  await save('lessons', { id: 'l-noshow', date: '2026-12-03', duration_min: 60, student_id: own, status: 'no_show', billable: 0, rate_cents: 3333 });
  await save('assessments', { id: 'a-1', student_id: own, date: '2026-12-01', title: 'Quiz', score: 6.5, max_score: 9 });
  await save('payments', { id: 'p-keep', student_id: own, date: '2026-12-03', amount_cents: 1234, method: 'cash', note: 'He said "thanks", twice' });
  await save('payments', { id: 'p-gone', student_id: own, date: '2026-12-03', amount_cents: 999, method: 'cash' });
  const store = dbStore();
  await query('UPDATE payments SET deleted = 1 WHERE id = ?', ['p-gone']);
  await save('settings', { id: 'currency', value: JSON.stringify('TRY') });
  await save('settings', { id: 'defaultRateCents', value: JSON.stringify(3000) });

  const before = await store.readAll();
  const ledgerBefore = await loadLedger(1);
  const file = await exportText();

  resetDb(); // erase everything
  expect(Object.values(await store.readAll()).flat()).toHaveLength(0);
  expect(await restore(file)).toBeGreaterThan(0);

  expect((await query<{ billing: string }>('SELECT billing FROM lessons WHERE id = ?', ['l-grp']))[0].billing).toBe('group');
  expect(await store.readAll()).toEqual(before); // every column of every row, tombstones and stamps included
  const ledgerAfter = await loadLedger(1);
  const totals = (l: typeof ledgerBefore) => ({ ...allTime(l), accounts: allTime(l).accounts.sort((a, b) => (a.account.studentId ?? a.account.groupId!).localeCompare(b.account.studentId ?? b.account.groupId!)) });
  expect(totals(ledgerAfter)).toEqual(totals(ledgerBefore));
  const byPayer = (l: typeof ledgerBefore) => Object.fromEntries(Object.entries(l.charges).map(([id, cs]) => [id, cs.map((c) => `${c.studentId ?? c.groupId}=${c.cents}`).sort()])); // row order inside a lesson is not meaningful
  expect(byPayer(ledgerAfter)).toEqual(byPayer(ledgerBefore));
  expect(ledgerAfter.payments).toEqual(ledgerBefore.payments);
  // Restoring the same file again changes nothing.
  expect(await restore(file)).toBe(0);
  expect(await store.readAll()).toEqual(before);
});

test('restoring over newer local edits keeps the local values', async () => {
  resetDb();
  const id = await save('students', { name: 'Old name' });
  const old = await exportText();
  await save('students', { id, name: 'New name' });
  expect(await restore(old)).toBe(0);
  expect((await query<{ name: string }>('SELECT name FROM students WHERE id = ?', [id]))[0].name).toBe('New name');
});
