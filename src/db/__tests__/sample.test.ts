import { query, save } from '../db';
import { hasSampleData, loadSampleData, removeSampleData } from '../sample';
import { TABLES } from '../schema';

// vi.mock is hoisted above static imports, hence the dynamic ones.
// An in-memory SQLite with the real migrations behind the same save/remove/query contract as db.ts.
vi.mock('../db', async () => {
  const { DatabaseSync } = await import('node:sqlite');
  const { COLUMNS, MIGRATIONS } = await import('../schema');
  const sql = new DatabaseSync(':memory:');
  for (const m of MIGRATIONS) sql.exec(m);
  type P = string | number | null;
  const all = async (q: string, p: P[] = []) => sql.prepare(q).all(...p);
  let n = 0;
  const stamp = () => String(++n).padStart(13, '0');
  return {
    query: all,
    first: async (q: string, p: P[] = []) => (await all(q, p))[0] ?? null,
    useFirst: vi.fn(),
    transaction: async (fn: () => Promise<void>) => fn(),
    remove: async (table: string, id: string) => void sql.prepare(`UPDATE ${table} SET deleted = 1, updated_at = ? WHERE id = ?`).run(stamp(), id),
    save: async (table: keyof typeof COLUMNS, row: Record<string, P> & { id?: string }) => {
      const id = row.id ?? `uuid-${++n}`;
      const cols = (COLUMNS[table] as readonly string[]).filter((c) => row[c] !== undefined);
      const values = cols.map((c) => row[c]);
      if (row.id) {
        const set = [...cols, 'updated_at', 'deleted'].map((c) => `${c} = ?`).join(', ');
        if (sql.prepare(`UPDATE ${table} SET ${set} WHERE id = ?`).run(...values, stamp(), 0, id).changes) return id;
      }
      const names = ['id', ...cols, 'updated_at', 'deleted'];
      sql.prepare(`INSERT INTO ${table} (${names.join(', ')}) VALUES (${names.map(() => '?').join(', ')})`).run(id, ...values, stamp(), 0);
      return id;
    },
  };
});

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
