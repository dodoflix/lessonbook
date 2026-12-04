// Build a Lessonbook snapshot (the sync/backup file format) as another device or an old backup would hold it.
// Only the columns a test cares about are needed; the database fills in defaults.
import { TODAY } from './fixtures';

type Cells = Record<string, string | number | null>;
export type Seed = Partial<Record<'students' | 'groups' | 'group_members' | 'lessons' | 'attendance' | 'syllabus_items' | 'assessments' | 'payments' | 'slots' | 'events', Cells[]>> & {
  /** Settings by key, e.g. { teacherName: 'Ayşe', currency: 'TRY' } (stored JSON-encoded like the app does). */
  settings?: Record<string, unknown>;
};

/** HLC-shaped stamp: 13-digit ms, 4-char counter, device id. `n` orders stamps; larger = newer. */
export const stamp = (n: number, device = 'fixture') => `${String(1_796_000_000_000 + n).padStart(13, '0')}.${n.toString(36).padStart(4, '0').slice(-4)}.${device}`;

let rowSeq = 0;

export function snapshot(seed: Seed, device = 'fixture-device', at = 1, name = 'Fixture phone') {
  const tables: Record<string, Cells[]> = {};
  for (const [table, rows] of Object.entries(seed)) {
    if (table === 'settings') continue;
    tables[table] = (rows as Cells[]).map((r) => ({ updated_at: stamp(at, device), deleted: 0, created_at: `${TODAY}T05:00:00.000Z`, ...r, id: String(r.id ?? `${table}-${++rowSeq}`) }));
  }
  tables.settings = Object.entries(seed.settings ?? {}).map(([id, v]) => ({ id, value: JSON.stringify(v), updated_at: stamp(at, device), deleted: 0 }));
  return { format: 'lessonbook-sync', version: 1, schema: 4, deviceId: device, deviceName: name, exportedAt: `${TODAY}T07:00:00.000Z`, tables };
}

export const snapshotJson = (seed: Seed, device?: string, at?: number) => JSON.stringify(snapshot(seed, device, at));

/** A small teacher account: two students, one group, a few lessons and a payment. */
export const TEACHER: Seed = {
  settings: { teacherName: 'Ayşe Hoca', currency: 'TRY', defaultRateCents: 50000 },
  students: [
    { id: 's-ece', name: 'Ece Şahin', subject: 'Matematik', color: 1, rate_cents: 50000 },
    { id: 's-ali', name: 'Ali Çelik', subject: 'Fizik', color: 2, rate_cents: 60000 },
  ],
  groups: [{ id: 'g-9a', name: '9-A Geometri', subject: 'Matematik', color: 3, rate_cents: 20000, billing: 'per_student' }],
  group_members: [
    { id: 'g-9a:s-ece', group_id: 'g-9a', student_id: 's-ece' },
    { id: 'g-9a:s-ali', group_id: 'g-9a', student_id: 's-ali' },
  ],
  lessons: [
    { id: 'l-1', date: '2026-12-01', start_time: '16:00', duration_min: 60, student_id: 's-ece', topic: 'Türev', rate_cents: 50000, status: 'done', billable: 1 },
    { id: 'l-2', date: '2026-12-02', start_time: '17:00', duration_min: 60, student_id: 's-ali', topic: 'Kuvvet', rate_cents: 60000, status: 'done', billable: 1 },
  ],
  payments: [{ id: 'p-1', student_id: 's-ece', date: '2026-12-02', amount_cents: 50000, method: 'cash' }],
};
