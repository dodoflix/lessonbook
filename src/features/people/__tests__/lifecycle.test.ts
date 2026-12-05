import { beforeEach, describe, expect, it, vi } from 'vitest';

// The module under test talks to SQLite through `@/db/db`; replace it with spies that answer the few queries lifecycle code makes.
const db = vi.hoisted(() => ({
  history: { lessons: 0, payments: 0, attendance: 0, assessments: 0, syllabus: 0 },
  slots: [] as object[],
  query: vi.fn(),
  save: vi.fn(async (..._a: unknown[]) => 'id'),
  remove: vi.fn(async (..._a: unknown[]) => undefined),
  run: vi.fn(async (..._a: unknown[]) => undefined),
}));
vi.mock('@/db/db', () => ({
  query: db.query,
  save: db.save,
  remove: db.remove,
  run: db.run,
  subscribe: vi.fn(),
  transaction: (fn: () => Promise<void>) => fn(),
  useFirst: vi.fn(),
  useQuery: vi.fn(),
}));

import { archiveGroup, archiveStudent, deleteGroup, deleteStudent, hasHistory, restoreStudent } from '../data';

const slot = { id: 'sl1', weekday: 2, start_time: '16:00', duration_min: 60, student_id: 's1', group_id: null, starts_on: '2026-01-01', ends_on: null, updated_at: '', deleted: 0 };

beforeEach(() => {
  vi.clearAllMocks();
  db.history = { lessons: 0, payments: 0, attendance: 0, assessments: 0, syllabus: 0 };
  db.slots = [];
  db.query.mockImplementation(async (sql: string) => {
    if (sql.includes('AS lessons')) return [db.history];
    if (sql.includes('FROM slots')) return db.slots;
    return []; // no later one-offs
  });
});

describe('delete is only for the unused', () => {
  it.each(['lessons', 'payments', 'attendance', 'assessments', 'syllabus'] as const)('refuses a student with %s and writes nothing', async (kind) => {
    db.history[kind] = 1;
    await expect(deleteStudent('s1')).rejects.toThrow(/history/);
    expect(db.remove).not.toHaveBeenCalled();
    expect(db.run).not.toHaveBeenCalled();
  });

  it('refuses a group with lessons, payments or syllabus', async () => {
    for (const kind of ['lessons', 'payments', 'attendance', 'syllabus'] as const) {
      db.history = { lessons: 0, payments: 0, attendance: 0, assessments: 0, syllabus: 0, [kind]: 2 };
      await expect(deleteGroup('g1')).rejects.toThrow(/history/);
    }
    expect(db.remove).not.toHaveBeenCalled();
  });

  it('deletes an unused student with their schedule and memberships only', async () => {
    await deleteStudent('s1');
    expect(db.remove).toHaveBeenCalledWith('students', 's1');
    const touched = db.run.mock.calls.map(([sql]) => String(sql));
    expect(touched).toHaveLength(2);
    expect(touched.some((sql) => sql.includes('UPDATE slots'))).toBe(true);
    expect(touched.some((sql) => sql.includes('UPDATE group_members'))).toBe(true);
  });

  it('knows what counts as history', () => {
    expect(hasHistory({ lessons: 0, payments: 0, attendance: 0, assessments: 0, syllabus: 0 })).toBe(false);
    expect(hasHistory({ lessons: 0, payments: 0, attendance: 0, assessments: 1, syllabus: 0 })).toBe(true);
  });
});

describe('archive and restore', () => {
  it('ends the weekly series from the given day and flags the student, touching no history', async () => {
    db.slots = [slot];
    await archiveStudent('s1', '2026-12-10');
    expect(db.save).toHaveBeenCalledWith('slots', { id: 'sl1', ends_on: '2026-12-09' });
    expect(db.save).toHaveBeenLastCalledWith('students', { id: 's1', archived: 1 });
    expect(db.remove).not.toHaveBeenCalledWith('lessons', expect.anything());
    expect(db.run).not.toHaveBeenCalled(); // no cascading tombstones: lessons, payments, attendance, scores and syllabus stay
  });

  it('drops a series that had not started yet and archives a group the same way', async () => {
    db.slots = [{ ...slot, id: 'later', starts_on: '2026-12-15', student_id: null, group_id: 'g1' }];
    await archiveGroup('g1', '2026-12-10');
    expect(db.remove).toHaveBeenCalledWith('slots', 'later');
    expect(db.save).toHaveBeenLastCalledWith('groups', { id: 'g1', archived: 1 });
  });

  it('removes later one-offs nobody has logged', async () => {
    db.query.mockImplementation(async (sql: string) => (sql.includes('FROM events e') ? [{ id: 'ev1' }] : sql.includes('FROM slots') ? [] : [db.history]));
    await archiveStudent('s1', '2026-12-10');
    expect(db.remove).toHaveBeenCalledWith('events', 'ev1');
  });

  it('restore only clears the flag: the schedule stays ended', async () => {
    await restoreStudent('s1');
    expect(db.save).toHaveBeenCalledTimes(1);
    expect(db.save).toHaveBeenCalledWith('students', { id: 's1', archived: 0 });
    expect(db.query).not.toHaveBeenCalled();
  });
});
