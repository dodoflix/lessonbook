import type { Occurrence } from '@/features/calendar/occurrences';

import { MAX_PENDING, planReminders, type PlanContext } from '../plan';
import type { Prefs } from '../types';

const ctx: PlanContext = {
  t: (k, v) => `${k} ${JSON.stringify(v ?? {})}`,
  time: (h) => h,
  name: (o) => (o.studentId === 'gone' ? null : 'Ada'),
  topic: (o) => (o.studentId === 's2' ? 'Fractions' : null),
};
const on: Prefs = { before: 10, checkIn: true };
const at = (date: string, time: string) => new Date(`${date}T${time}:00`).getTime();
const NOW = at('2026-03-02', '10:00');

const occ = (p: Partial<Occurrence> & { key: string }): Occurrence => ({
  slotId: 'slot',
  eventId: null,
  date: '2026-03-02',
  startTime: '14:00',
  durationMin: 60,
  studentId: 's1',
  groupId: null,
  status: 'scheduled',
  lessonId: null,
  lesson: null,
  ...p,
});

test('before reminder N minutes ahead and check-in at the end, with deterministic ids', () => {
  const [a, b] = planReminders([occ({ key: 'slot:2026-03-02' })], on, NOW, ctx);
  expect([a.id, a.kind, a.fireAt]).toEqual(['before:slot:2026-03-02', 'before', at('2026-03-02', '13:50')]);
  expect([b.id, b.kind, b.fireAt]).toEqual(['checkin:slot:2026-03-02', 'checkin', at('2026-03-02', '15:00')]);
  expect(b.data.url).toBe('/log?eventKey=slot%3A2026-03-02&date=2026-03-02');
  expect(a.data.url).toBe('/calendar');
  expect(planReminders([occ({ key: 'slot:2026-03-02' })], on, NOW, ctx).map((p) => p.id)).toEqual([a.id, b.id]);
});

test('topic hint only when the owner has a previous topic', () => {
  const [plain] = planReminders([occ({ key: 'k1' })], on, NOW, ctx);
  const [hinted] = planReminders([occ({ key: 'k2', studentId: 's2' })], on, NOW, ctx);
  expect(plain.body).toContain('reminders.before.body ');
  expect(hinted.body).toContain('reminders.before.bodyTopic');
  expect(hinted.body).toContain('Fractions');
});

test('prefs off, cancelled, completed, untimed and ownerless sessions produce nothing', () => {
  const o = occ({ key: 'k' });
  expect(planReminders([o], { before: 0, checkIn: false }, NOW, ctx)).toEqual([]);
  expect(planReminders([occ({ key: 'k', status: 'cancelled' })], on, NOW, ctx)).toEqual([]);
  expect(planReminders([occ({ key: 'k', lessonId: 'l1' })], on, NOW, ctx)).toEqual([]);
  expect(planReminders([occ({ key: 'k', startTime: null })], on, NOW, ctx)).toEqual([]);
  expect(planReminders([occ({ key: 'k', studentId: 'gone' })], on, NOW, ctx)).toEqual([]);
  expect(planReminders([o], { before: 0, checkIn: true }, NOW, ctx).map((p) => p.kind)).toEqual(['checkin']);
  expect(planReminders([o], { before: 5, checkIn: false }, NOW, ctx).map((p) => p.kind)).toEqual(['before']);
});

test('past fire times are dropped but the other notification stays', () => {
  const now = at('2026-03-02', '13:55'); // reminder (13:50) passed, class still ahead
  expect(planReminders([occ({ key: 'k' })], on, now, ctx).map((p) => p.kind)).toEqual(['checkin']);
  expect(planReminders([occ({ key: 'k' })], on, at('2026-03-02', '15:01'), ctx)).toEqual([]);
});

test('session crossing midnight still gets its check-in the next day', () => {
  const late = occ({ key: 'k', date: '2026-03-01', startTime: '23:30' });
  const now = at('2026-03-01', '23:45');
  expect(planReminders([late], on, now, ctx).map((p) => [p.kind, p.fireAt])).toEqual([['checkin', at('2026-03-02', '00:30')]]);
});

test('only the next 7 days are planned', () => {
  const inside = occ({ key: 'in', date: '2026-03-09', startTime: '09:00' });
  const outside = occ({ key: 'out', date: '2026-03-10', startTime: '11:00' });
  expect(planReminders([inside, outside], on, NOW, ctx).map((p) => p.data.key)).toEqual(['in', 'in']);
});

test('caps at the iOS pending limit, nearest first, and dedupes repeated occurrences', () => {
  const many = Array.from({ length: 50 }, (_, i) => occ({ key: `k${i}`, date: `2026-03-0${3 + (i % 5)}`, startTime: `${String(8 + (i % 10)).padStart(2, '0')}:00` }));
  const plan = planReminders([...many, ...many], on, NOW, ctx);
  expect(plan).toHaveLength(MAX_PENDING);
  expect(new Set(plan.map((p) => p.id)).size).toBe(MAX_PENDING);
  expect(plan.map((p) => p.fireAt)).toEqual([...plan.map((p) => p.fireAt)].sort((a, b) => a - b));
  const all = planReminders(many, on, NOW, { ...ctx });
  expect(plan[MAX_PENDING - 1].fireAt).toBe(all[MAX_PENDING - 1].fireAt);
});

test('rescheduled occurrence keeps its id but changes signature', () => {
  const [a] = planReminders([occ({ key: 'slot:2026-03-02' })], on, NOW, ctx);
  const [b] = planReminders([occ({ key: 'slot:2026-03-02', eventId: 'slot:2026-03-02', startTime: '16:00' })], on, NOW, ctx);
  expect(b.id).toBe(a.id);
  expect(b.data.sig).not.toBe(a.data.sig);
});
