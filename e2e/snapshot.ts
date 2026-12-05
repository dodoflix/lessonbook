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

/**
 * A busy account for scroll tests: 60 students, 8 groups of 4, 120 lessons on 1-4 December (two or three per hour slot, so week grids stay readable),
 * one student (`bs-0`) with 60 more lessons in November, and 40 payments. Ids: `bs-N`, `bg-N`.
 */
export function bulkSeed(): Seed {
  const pad = (n: number, w = 2) => String(n).padStart(w, '0');
  const groups = Array.from({ length: 8 }, (_, g) => g);
  return {
    students: Array.from({ length: 60 }, (_, i) => ({ id: `bs-${i}`, name: `Bulk Student ${pad(i)}`, subject: 'Maths', color: i % 8, rate_cents: 3000 })),
    groups: groups.map((g) => ({ id: `bg-${g}`, name: `Bulk Group ${g}`, subject: 'English', color: g % 8, rate_cents: 2000, billing: 'per_student' })),
    group_members: groups.flatMap((g) => [0, 1, 2, 3].map((m) => ({ id: `bg-${g}:bs-${g * 4 + m}`, group_id: `bg-${g}`, student_id: `bs-${g * 4 + m}` }))),
    lessons: [
      ...Array.from({ length: 60 }, (_, i) => ({ id: `bx-${i}`, date: `2026-11-${pad(1 + (i % 28))}`, start_time: '09:00', duration_min: 60, student_id: 'bs-0', topic: `Long ${i}`, rate_cents: 3000, status: 'done', billable: 1 })),
      ...Array.from({ length: 120 }, (_, i) => ({ id: `bl-${i}`, date: `2026-12-${pad(1 + (Math.floor(i / 12) % 4))}`, start_time: `${pad(8 + (i % 12))}:00`, duration_min: 60, student_id: `bs-${i % 60}`, topic: `Topic ${i}`, rate_cents: 3000, status: 'done', billable: 1 })),
    ],
    payments: Array.from({ length: 40 }, (_, i) => ({ id: `bp-${i}`, student_id: `bs-${i}`, date: '2026-12-02', amount_cents: 3000, method: 'cash' })),
  };
}
