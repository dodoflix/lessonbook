import { DatabaseSync } from 'node:sqlite';

import { allTime, loadLedger } from '@/features/money/balance';

import { query, save } from '../db';
import { MIGRATIONS } from '../schema';
import { resetDb } from './memoryDb';

// vi.mock is hoisted above static imports, hence the dynamic import.
vi.mock('../db', async () => (await import('./memoryDb')).dbMock);

const owed = async (groupId: string) => allTime(await loadLedger(1)).accounts.find((a) => a.account.groupId === groupId)?.totalBilledCents ?? 0;
const billedTo = async (studentId: string) => allTime(await loadLedger(1)).accounts.find((a) => a.account.studentId === studentId)?.totalBilledCents ?? 0;

test('the migration stamps existing group lessons with their group\'s current mode and leaves individual lessons null', () => {
  const sql = new DatabaseSync(':memory:');
  for (const m of MIGRATIONS.slice(0, -1)) sql.exec(m);
  const ins = (table: string, o: Record<string, string | number | null>) =>
    sql.prepare(`INSERT INTO ${table} (${Object.keys(o).join(', ')}) VALUES (${Object.keys(o).map(() => '?').join(', ')})`).run(...Object.values(o));
  ins('groups', { id: 'gw', updated_at: 'x', billing: 'group' });
  ins('groups', { id: 'ge', updated_at: 'x', billing: 'per_student' });
  ins('lessons', { id: 'l1', updated_at: 'x', date: '2026-12-01', group_id: 'gw' });
  ins('lessons', { id: 'l2', updated_at: 'x', date: '2026-12-01', group_id: 'ge' });
  ins('lessons', { id: 'l3', updated_at: 'x', date: '2026-12-01', student_id: 's' });
  ins('lessons', { id: 'l4', updated_at: 'x', date: '2026-12-01', group_id: 'missing' }); // orphan: nothing to copy
  sql.exec(MIGRATIONS.at(-1)!);
  const got = Object.fromEntries((sql.prepare('SELECT id, billing FROM lessons').all() as { id: string; billing: string | null }[]).map((r) => [r.id, r.billing]));
  expect(got).toEqual({ l1: 'group', l2: 'per_student', l3: null, l4: null });
});

test('switching a group\'s billing mode keeps what was billed and applies the new mode to later lessons only', async () => {
  resetDb();
  const g = await save('groups', { name: 'Class', rate_cents: 3000, billing: 'group' });
  for (const s of ['a', 'b']) await save('group_members', { id: `${g}:${s}`, group_id: g, student_id: s });
  const lesson = async (id: string, billing: 'group' | 'per_student' | null) => {
    await save('lessons', { id, date: '2026-12-01', duration_min: 60, group_id: g, status: 'done', billable: 1, rate_cents: 3000, billing });
    for (const s of ['a', 'b']) await save('attendance', { id: `${id}:${s}`, lesson_id: id, student_id: s, status: 'present' });
  };
  await lesson('before', 'group');
  expect([await owed(g), await billedTo('a')]).toEqual([3000, 0]);

  await save('groups', { id: g, billing: 'per_student' });
  expect([await owed(g), await billedTo('a'), await billedTo('b')]).toEqual([3000, 0, 0]); // history unchanged

  await lesson('after', 'per_student');
  expect([await owed(g), await billedTo('a'), await billedTo('b')]).toEqual([3000, 3000, 3000]);

  // A row from an older app has no mode of its own: it follows the group's current one.
  await lesson('legacy', null);
  expect([await owed(g), await billedTo('a')]).toEqual([3000, 6000]);
});

test('a lesson row synced without the column keeps the billing it already has', async () => {
  resetDb();
  const { merge, normalizeTables } = await import('@/sync/merge');
  const { dbStore } = await import('@/sync/store');
  const g = await save('groups', { billing: 'per_student' });
  await save('lessons', { id: 'l', date: '2026-12-01', group_id: g, billing: 'group' });
  const local = await dbStore().readAll();
  const row = local.lessons![0];
  const { billing: _drop, ...oldDeviceRow } = row; // what a device on the previous build writes back
  const remote = normalizeTables({ lessons: [{ ...oldDeviceRow, topic: 'edited elsewhere', updated_at: '9999999999999.0000.old-device' }] });
  const r = merge(local, remote);
  expect(r.merged.lessons![0]).toMatchObject({ topic: 'edited elsewhere', billing: 'group' });
  await dbStore().apply(r.changes, r.maxStamp);
  expect((await query<{ billing: string }>('SELECT billing FROM lessons WHERE id = ?', ['l']))[0].billing).toBe('group');
});

test('charge-by, lesson length, rates, currency and the pay schedule never re-price lessons already logged', async () => {
  resetDb();
  const { setSetting } = await import('@/db/settings');
  const { setPayday } = await import('@/features/money/payday');
  const s = await save('students', { name: 'Ece', rate_cents: 5000 });
  await save('lessons', { id: 'hourly', date: '2026-11-10', duration_min: 90, student_id: s, status: 'done', billable: 1, rate_cents: 5000, lesson_count: null });
  await save('lessons', { id: 'block', date: '2026-11-12', duration_min: 80, student_id: s, status: 'done', billable: 1, rate_cents: 2500, lesson_count: 2 });
  const read = async () => {
    const l = await loadLedger(1);
    return { charges: l.charges, billed: allTime(l).billedCents };
  };
  const before = await read();
  expect(before.billed).toBe(7500 + 5000);

  await setSetting('billingUnit', 'lesson');
  await setSetting('lessonMinutes', 40);
  await setSetting('defaultRateCents', 1234);
  await setSetting('currency', 'TRY');
  await save('students', { id: s, rate_cents: 100 });
  await setPayday({ payMode: 'payday', paydayDay: 15 });
  await setPayday({ paydayDay: 31 });
  await setPayday({ payMode: 'per_account' });
  expect(await read()).toEqual(before);
});
