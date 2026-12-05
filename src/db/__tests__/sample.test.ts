import { query, save } from '../db';
import { hasSampleData, loadSampleData, removeSampleData } from '../sample';
import { TABLES } from '../schema';

// vi.mock is hoisted above static imports, hence the dynamic import; the real migrations run behind the same save/remove/query contract as db.ts.
vi.mock('../db', async () => (await import('./memoryDb')).dbMock);

const live = async (table: string) => (await query<{ id: string }>(`SELECT id FROM ${table} WHERE deleted = 0`)).map((r) => r.id);
const liveCount = async () => (await Promise.all(TABLES.filter((t) => t !== 'settings').map(live))).flat().length;

test('every sample row has a sample- id', async () => {
  await loadSampleData();
  for (const table of TABLES.filter((t) => t !== 'settings' && t !== 'events')) {
    const ids = await live(table);
    expect(ids.length, table).toBeGreaterThan(0);
    expect(ids.every((id) => id.startsWith('sample-')), table).toBe(true);
  }
  expect(await hasSampleData()).toBe(true);
});

test('loading twice adds nothing; removing then adding again restores the same rows', async () => {
  await removeSampleData();
  await loadSampleData();
  const once = await liveCount();
  await loadSampleData();
  expect(await liveCount()).toBe(once);

  await removeSampleData();
  expect(await liveCount()).toBe(0);
  expect(await hasSampleData()).toBe(false);
  await loadSampleData();
  expect(await liveCount()).toBe(once);
});

test('removal takes what the teacher attached to sample students, and keeps real data', async () => {
  await removeSampleData();
  await loadSampleData();
  const real = await save('students', { name: 'Real Rita' });
  const realLesson = await save('lessons', { date: '2026-01-05', student_id: real, rate_cents: 1000 });
  const realPayment = await save('payments', { student_id: real, date: '2026-01-06', amount_cents: 500 });
  // Added later by the teacher for sample owners (random ids).
  await save('lessons', { date: '2026-01-05', student_id: 'sample-student-0', rate_cents: 1000 });
  await save('payments', { group_id: 'sample-group-0', date: '2026-01-06', amount_cents: 500 });
  await save('assessments', { student_id: 'sample-student-1', date: '2026-01-07', title: 'Quiz' });
  await save('group_members', { id: `sample-group-0:${real}`, group_id: 'sample-group-0', student_id: real });
  await save('events', { date: '2026-01-08', student_id: 'sample-student-2' });
  await save('attendance', { lesson_id: realLesson, student_id: 'sample-student-0' });

  await removeSampleData();

  const left = Object.fromEntries(await Promise.all(TABLES.filter((t) => t !== 'settings').map(async (t) => [t, await live(t)])));
  expect(left.students).toEqual([real]);
  expect(left.lessons).toEqual([realLesson]);
  expect(left.payments).toEqual([realPayment]);
  for (const t of ['groups', 'group_members', 'attendance', 'syllabus_items', 'assessments', 'slots', 'events']) expect(left[t], t).toEqual([]);
  expect(await hasSampleData()).toBe(false);
});
