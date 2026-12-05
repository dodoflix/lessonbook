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

/**
 * A hand-computed account for the data-integrity spec (frozen now = Fri 2026-12-04; week Mon 30 Nov – Sun 6 Dec). Amounts in cents.
 *
 *   Ece   $50/h   30 Nov 60m ........................ 50.00  (Monday: this week, last month)
 *                 2 Dec 2 lessons × $25 (80m) ....... 50.00
 *                 4 Dec 60m, untimed ................ 50.00
 *                 24 Nov 60m ........................ 50.00
 *                 10 Nov 60m at the old rate $45 .... 45.00  (a rate change mid-month: the lesson keeps its snapshot)
 *                 20 Dec 2025 60m ................... 50.00  (last year)
 *                 paid 20.00 (2 Dec) + 45.00 (12 Nov)  → owes 230.00
 *                 syllabus 2 of 4 covered; scores 70% → 80% → 90% (trending up); homework missed / done / partly = 50%
 *   Ali   $60/h   1 Dec 90m ......................... 90.00;  2 Nov 30m .... 30.00;  3 Dec cancelled .... 0
 *                 paid 30.00 → owes 90.00
 *   Can   default 4 Dec 3 lessons × $15 (120m) ...... 45.00;  3 Dec no-show, billed 40.00 (no time taught);
 *                 15 Jan 50m at $35/h ............... 29.17 (2916.67 rounds up) → owes 114.17
 *   Deniz archived  20 Oct + 3 Nov 60m at $30 ....... 60.00, paid 20.00 → owes 40.00; his weekly series ended 3 Nov, 27 Oct cancelled
 *   9-A Matematik (each pays $20/h): 2 Dec 60m, Elif present, Mert late, Ece absent → Elif 20.00, Mert 20.00, Ece nothing
 *                 paid: Elif 10.00 (owes 10.00), Mert 50.00 (30.00 in credit)
 *   IELTS Akşam (the group pays $80/h): 3 Dec 90m ... 120.00, paid 50.00 → owes 70.00 (Ali absent, Can present: no matter)
 */
export const FIGURES = {
  /** Earned / received / minutes taught / lessons taught per period. */
  week: { earned: 48500, received: 16000, minutes: 560, lessons: 10 },
  december: { earned: 43500, received: 16000, minutes: 500, lessons: 9 },
  november: { earned: 20500, received: 6500, minutes: 270, lessons: 5 },
  y2026: { earned: 69917, received: 22500, minutes: 880, lessons: 16 },
  y2025: { earned: 5000, received: 0, minutes: 60, lessons: 1 },
  /** Everyone's all-time balance (billed − paid); positive = owed to the teacher. */
  balance: { 's-ece': 23000, 's-ali': 9000, 's-can': 11417, 's-deniz': 4000, 's-elif': 1000, 's-mert': -3000, 'g-ielts': 7000 } as Record<string, number>,
  outstanding: 55417,
  /** Per weekday of the current week. */
  weekBars: { 1: 5000, 2: 9000, 3: 9000, 4: 16000, 5: 9500, 6: 0, 7: 0 } as Record<number, number>,
};

export function integritySeed(lang: 'en' | 'tr'): Seed {
  const lesson = (id: string, o: Cells): Cells => ({ id, start_time: null, duration_min: 60, topic: '', status: 'done', billable: 1, lesson_count: null, event_key: null, homework: '', homework_status: null, ...o });
  return {
    settings: { teacherName: 'Ayşe Hoca', currency: lang === 'tr' ? 'TRY' : 'USD', defaultRateCents: 4000 },
    students: [
      { id: 's-ece', name: 'Ece Şahin', subject: 'Matematik', color: 1, rate_cents: 5000 },
      { id: 's-ali', name: 'Ali Çelik', subject: 'Fizik', color: 2, rate_cents: 6000 },
      { id: 's-can', name: 'Can Öz', subject: 'Kimya', color: 3 }, // no own rate: the default applies to new lessons
      { id: 's-deniz', name: 'Deniz Aydın', subject: 'Tarih', color: 4, rate_cents: 3000, archived: 1 },
      { id: 's-elif', name: 'Elif Demir', subject: 'Matematik', color: 5 },
      { id: 's-mert', name: 'Mert Kaya', subject: 'Matematik', color: 6 },
    ],
    groups: [
      { id: 'g-9a', name: '9-A Matematik', subject: 'Matematik', color: 7, rate_cents: 2000, billing: 'per_student' },
      { id: 'g-ielts', name: 'IELTS Akşam', subject: 'İngilizce', color: 0, rate_cents: 8000, billing: 'group' },
    ],
    group_members: [
      { id: 'g-9a:s-elif', group_id: 'g-9a', student_id: 's-elif' },
      { id: 'g-9a:s-mert', group_id: 'g-9a', student_id: 's-mert' },
      { id: 'g-9a:s-ece', group_id: 'g-9a', student_id: 's-ece' },
      { id: 'g-ielts:s-can', group_id: 'g-ielts', student_id: 's-can' },
      { id: 'g-ielts:s-ali', group_id: 'g-ielts', student_id: 's-ali' },
    ],
    slots: [
      { id: 'sl-ece', weekday: 1, start_time: '16:00', duration_min: 60, student_id: 's-ece', starts_on: '2026-11-30', ends_on: null },
      { id: 'sl-ali', weekday: 5, start_time: '14:00', duration_min: 60, student_id: 's-ali', starts_on: '2026-12-04', ends_on: null },
      { id: 'sl-can', weekday: 5, start_time: '08:00', duration_min: 120, student_id: 's-can', starts_on: '2026-12-04', ends_on: null },
      { id: 'sl-9a', weekday: 5, start_time: '17:00', duration_min: 60, group_id: 'g-9a', starts_on: '2026-12-04', ends_on: null },
      { id: 'sl-elif', weekday: 3, start_time: '15:00', duration_min: 60, student_id: 's-elif', starts_on: '2026-12-02', ends_on: '2026-12-02' }, // a series that ended after one session
      { id: 'sl-deniz', weekday: 2, start_time: '17:00', duration_min: 60, student_id: 's-deniz', starts_on: '2026-10-20', ends_on: '2026-11-03' },
    ],
    events: [
      { id: 'sl-deniz:2026-10-27', slot_id: 'sl-deniz', date: '2026-10-27', start_time: '17:00', duration_min: 60, student_id: 's-deniz', status: 'cancelled', note: '' },
      { id: 'sl-ece:2026-12-07', slot_id: 'sl-ece', date: '2026-12-08', start_time: '17:30', duration_min: 60, student_id: 's-ece', status: 'scheduled', note: '' }, // moved to Tuesday
      { id: 'sl-ali:2026-12-11', slot_id: 'sl-ali', date: '2026-12-11', start_time: '14:00', duration_min: 60, student_id: 's-ali', status: 'cancelled', note: '' },
    ],
    lessons: [
      lesson('l-ece-nov30', { date: '2026-11-30', start_time: '16:00', student_id: 's-ece', rate_cents: 5000, topic: 'Limit', event_key: 'sl-ece:2026-11-30', homework: 'Ödev 1', homework_status: 'missed' }),
      lesson('l-ali-dec1', { date: '2026-12-01', start_time: '17:00', duration_min: 90, student_id: 's-ali', rate_cents: 6000, topic: 'Kuvvet' }),
      lesson('l-ece-block', { date: '2026-12-02', start_time: '16:00', duration_min: 80, student_id: 's-ece', rate_cents: 2500, lesson_count: 2, topic: 'Türev' }),
      lesson('l-9a-dec2', { date: '2026-12-02', start_time: '18:00', group_id: 'g-9a', billing: 'per_student', rate_cents: 2000, topic: 'Üçgenler' }),
      lesson('l-ielts-dec3', { date: '2026-12-03', start_time: '18:30', duration_min: 90, group_id: 'g-ielts', billing: 'group', rate_cents: 8000, topic: 'Essay' }),
      lesson('l-can-noshow', { date: '2026-12-03', start_time: '15:00', student_id: 's-can', rate_cents: 4000, status: 'no_show' }),
      lesson('l-ali-cancel', { date: '2026-12-03', start_time: '17:00', student_id: 's-ali', rate_cents: 6000, status: 'cancelled', billable: 0 }),
      lesson('l-ece-today', { date: '2026-12-04', student_id: 's-ece', rate_cents: 5000, topic: 'İntegral' }), // untimed
      lesson('l-can-block', { date: '2026-12-04', start_time: '08:00', duration_min: 120, student_id: 's-can', rate_cents: 1500, lesson_count: 3, topic: 'Mol', event_key: 'sl-can:2026-12-04' }),
      lesson('l-ece-nov24', { date: '2026-11-24', start_time: '16:00', student_id: 's-ece', rate_cents: 5000, homework: 'Ödev 2', homework_status: 'done' }),
      lesson('l-ali-nov2', { date: '2026-11-02', start_time: '17:00', duration_min: 30, student_id: 's-ali', rate_cents: 6000 }),
      lesson('l-ece-nov10', { date: '2026-11-10', start_time: '16:00', student_id: 's-ece', rate_cents: 4500, homework: 'Ödev 3', homework_status: 'partial' }),
      lesson('l-deniz-oct20', { date: '2026-10-20', start_time: '17:00', student_id: 's-deniz', rate_cents: 3000, event_key: 'sl-deniz:2026-10-20' }),
      lesson('l-deniz-nov3', { date: '2026-11-03', start_time: '17:00', student_id: 's-deniz', rate_cents: 3000, event_key: 'sl-deniz:2026-11-03' }),
      lesson('l-ece-2025', { date: '2025-12-20', start_time: '16:00', student_id: 's-ece', rate_cents: 5000 }),
      lesson('l-can-jan', { date: '2026-01-15', start_time: '10:00', duration_min: 50, student_id: 's-can', rate_cents: 3500 }),
    ],
    attendance: [
      { id: 'l-9a-dec2:s-elif', lesson_id: 'l-9a-dec2', student_id: 's-elif', status: 'present' },
      { id: 'l-9a-dec2:s-mert', lesson_id: 'l-9a-dec2', student_id: 's-mert', status: 'late' },
      { id: 'l-9a-dec2:s-ece', lesson_id: 'l-9a-dec2', student_id: 's-ece', status: 'absent' },
      { id: 'l-ielts-dec3:s-can', lesson_id: 'l-ielts-dec3', student_id: 's-can', status: 'present' },
      { id: 'l-ielts-dec3:s-ali', lesson_id: 'l-ielts-dec3', student_id: 's-ali', status: 'absent' },
    ],
    syllabus_items: [
      { id: 'sy-1', student_id: 's-ece', title: 'Limit', position: 1000, covered_on: '2026-11-30', lesson_id: 'l-ece-nov30' },
      { id: 'sy-2', student_id: 's-ece', title: 'Türev', position: 2000, covered_on: '2026-12-02', lesson_id: 'l-ece-block' },
      { id: 'sy-3', student_id: 's-ece', title: 'İntegral', position: 3000, covered_on: null, lesson_id: null },
      { id: 'sy-4', student_id: 's-ece', title: 'Seri', position: 4000, covered_on: null, lesson_id: null },
    ],
    assessments: [
      { id: 'as-1', student_id: 's-ece', date: '2026-11-10', title: 'Quiz 1', score: 14, max_score: 20, notes: '' },
      { id: 'as-2', student_id: 's-ece', date: '2026-11-24', title: 'Quiz 2', score: 16, max_score: 20, notes: '' },
      { id: 'as-3', student_id: 's-ece', date: '2026-12-02', title: 'Sınav', score: 9, max_score: 10, notes: '' },
    ],
    payments: [
      { id: 'p-ece-dec', student_id: 's-ece', date: '2026-12-02', amount_cents: 2000, method: 'cash', note: '' },
      { id: 'p-ece-nov', student_id: 's-ece', date: '2026-11-12', amount_cents: 4500, method: 'transfer', note: '' },
      { id: 'p-ali', student_id: 's-ali', date: '2026-12-03', amount_cents: 3000, method: 'transfer', note: '' },
      { id: 'p-ielts', group_id: 'g-ielts', date: '2026-12-03', amount_cents: 5000, method: 'card', note: '' },
      { id: 'p-deniz', student_id: 's-deniz', date: '2026-11-05', amount_cents: 2000, method: 'cash', note: '' },
      { id: 'p-elif', student_id: 's-elif', date: '2026-12-01', amount_cents: 1000, method: 'cash', note: '' },
      { id: 'p-mert', student_id: 's-mert', date: '2026-12-02', amount_cents: 5000, method: 'cash', note: '' },
    ],
  };
}
