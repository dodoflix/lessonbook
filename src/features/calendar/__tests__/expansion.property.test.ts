import type { CalendarEvent, Lesson, Slot } from '@/db/schema';
import { addDays, isoWeekday } from '@/domain/dates';

import { adHocOccurrences, expandOccurrences, findConflicts, occurrenceState, withoutFutureOfArchived } from '../occurrences';

const base = { updated_at: '', deleted: 0 as const };
const rng = (seed: number) => () => {
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};

const FROM = '2027-12-20';
const TO = '2028-03-05'; // year end, a leap day, a DST change in most northern zones
const span = (from: string, to: string) => {
  const out: string[] = [];
  for (let d = from; d <= to; d = addDays(d, 1)) out.push(d);
  return out;
};
const ALL = span(FROM, TO);

function world(seed: number) {
  const r = rng(seed);
  const pick = <T,>(xs: readonly T[]) => xs[Math.floor(r() * xs.length)];
  const owners = ['a', 'b', 'c'];
  const slots: Slot[] = Array.from({ length: 2 + Math.floor(r() * 4) }, (_, i) => {
    const starts_on = pick(ALL);
    return { ...base, id: `s${i}`, weekday: 1 + Math.floor(r() * 7), start_time: pick(['09:00', '16:00', '18:30']), duration_min: pick([30, 60, 90]), student_id: pick(owners), group_id: null, starts_on, ends_on: r() < 0.4 ? addDays(starts_on, Math.floor(r() * 50)) : null };
  });
  const events: CalendarEvent[] = [];
  for (const s of slots) {
    for (let i = 0; i < 3; i++) {
      const orig = pick(ALL.filter((d) => isoWeekday(d) === s.weekday));
      if (!orig) continue;
      const cancelled = r() < 0.4;
      if (events.some((e) => e.id === `${s.id}:${orig}`)) continue; // ids are primary keys
      events.push({ ...base, id: `${s.id}:${orig}`, slot_id: s.id, date: cancelled ? orig : pick(ALL), start_time: pick(['08:00', '16:00', s.start_time]), duration_min: s.duration_min, student_id: s.student_id, group_id: null, status: cancelled ? 'cancelled' : 'scheduled', note: '' });
    }
  }
  for (let i = 0; i < 4; i++) events.push({ ...base, id: `one${i}`, slot_id: null, date: pick(ALL), start_time: r() < 0.8 ? '12:00' : null, duration_min: 45, student_id: pick(owners), group_id: null, status: r() < 0.2 ? 'cancelled' : 'scheduled', note: '' });
  const lessons: Lesson[] = Array.from({ length: 12 }, (_, i) => ({
    ...base, id: `l${i}`, date: pick(ALL), start_time: r() < 0.5 ? '16:00' : null, duration_min: 60, student_id: pick(owners), group_id: null, topic: '', notes: '', homework: '', homework_status: null,
    status: pick(['done', 'done', 'no_show', 'cancelled'] as const), billable: 1, rate_cents: 1000, created_at: '', event_key: null, lesson_count: null, billing: null,
  }));
  // Some lessons complete a session by key: a series occurrence (own date) or a one-off.
  for (const l of lessons.slice(0, 6)) {
    const own = expandOccurrences(slots, events, [], l.date, l.date)[0];
    if (own) Object.assign(l, { event_key: own.key, student_id: own.studentId }); // completing a session fixes the owner
  }
  return { slots, events, lessons };
}

const shape = (o: { date: string; key: string; status: string; startTime: string | null; durationMin: number }) => `${o.date}|${o.key}|${o.status}|${o.startTime}|${o.durationMin}`;

describe.each(Array.from({ length: 25 }, (_, i) => i + 1))('random calendar #%i', (seed) => {
  const { slots, events, lessons } = world(seed);
  const week = (from: string) => expandOccurrences(slots, events, lessons, from, addDays(from, 6));

  it('a week holds exactly what its seven days hold on their own', () => {
    for (const from of ['2027-12-27', '2028-01-03', '2028-02-28', '2028-02-07']) {
      const byDay = span(from, addDays(from, 6)).flatMap((d) => expandOccurrences(slots, events, lessons, d, d)).map(shape).sort();
      expect(week(from).map(shape).sort(), from).toEqual(byDay);
    }
  });

  it('weeks tile the whole span: one occurrence per series date, none twice, none outside its slot window', () => {
    const all = expandOccurrences(slots, events, lessons, FROM, TO);
    const keys = all.map((o) => o.key);
    expect(new Set(keys).size).toBe(keys.length);
    for (const o of all) {
      expect(o.date >= FROM && o.date <= TO).toBe(true);
      const slot = slots.find((s) => s.id === o.slotId);
      if (slot && !o.eventId) {
        expect(isoWeekday(o.date)).toBe(slot.weekday);
        expect(o.date >= slot.starts_on && (slot.ends_on === null || o.date <= slot.ends_on)).toBe(true);
      }
    }
    // Plain slot expansion: the count is exactly the weekdays in the slot's window, minus overridden dates.
    for (const s of slots) {
      const own = ALL.filter((d) => isoWeekday(d) === s.weekday && d >= s.starts_on && (s.ends_on === null || d <= s.ends_on));
      const overridden = new Set(events.filter((e) => e.slot_id === s.id).map((e) => e.id));
      expect(all.filter((o) => o.slotId === s.id && !o.eventId).map((o) => o.date)).toEqual(own.filter((d) => !overridden.has(`${s.id}:${d}`)));
    }
  });

  it('cancelled sessions are marked, never dropped; a moved session shows once, at its new date', () => {
    const all = expandOccurrences(slots, events, lessons, FROM, TO);
    for (const e of events) {
      if (!e.slot_id) continue;
      const s = slots.find((x) => x.id === e.slot_id)!;
      const orig = e.id.slice(e.id.lastIndexOf(':') + 1);
      const valid = orig >= s.starts_on && (s.ends_on === null || orig <= s.ends_on);
      const shown = all.filter((o) => o.key === e.id);
      expect(shown, e.id).toHaveLength(valid ? 1 : 0);
      if (valid) expect([shown[0].date, shown[0].status]).toEqual([e.date, e.status]);
      expect(all.some((o) => o.key === e.id && o.date === orig && e.date !== orig)).toBe(false); // nothing left behind on the original date
    }
  });

  it('every lesson of the span is on the calendar exactly once: completing a session, or as an ad hoc item', () => {
    const occs = expandOccurrences(slots, events, lessons, FROM, TO);
    const adHoc = adHocOccurrences(occs, lessons, FROM, TO);
    const seen = [...occs.map((o) => o.lessonId), ...adHoc.map((o) => o.lessonId)].filter(Boolean);
    expect(new Set(seen).size).toBe(seen.length); // never shown twice
    expect([...seen].sort()).toEqual(lessons.map((l) => l.id).sort()); // never lost
    // A session's lesson belongs to the same owner.
    for (const o of occs) if (o.lesson) expect(o.lesson.student_id).toBe(o.studentId);
  });

  it('a logged session reads as its lesson (done, no-show, cancelled), whatever the clock or a cancellation row says', () => {
    for (const o of expandOccurrences(slots, events, lessons, FROM, TO)) {
      if (o.lesson) expect(occurrenceState(o, '2030-01-01', '00:00')).toBe({ done: 'done', no_show: 'no_show', cancelled: 'cancelled' }[o.lesson.status]);
      else expect(occurrenceState(o, '2030-01-01', '00:00')).toBe(o.status === 'cancelled' ? 'cancelled' : 'checkin');
    }
  });

  it('conflicts only ever pair sessions that overlap on one date', () => {
    const occs = expandOccurrences(slots, events, lessons, FROM, TO);
    const hit = findConflicts(occs);
    for (const o of occs.filter((x) => hit.has(x.key))) {
      const start = (x: typeof o) => Number(x.startTime!.slice(0, 2)) * 60 + Number(x.startTime!.slice(3));
      const overlaps = occs.some((p) => p !== o && p.date === o.date && p.status === 'scheduled' && p.startTime && p.lesson?.status !== 'cancelled' && start(p) < start(o) + o.durationMin && start(o) < start(p) + p.durationMin);
      expect(overlaps, o.key).toBe(true);
    }
  });

  it('an archived owner keeps every past session and loses all from today on', () => {
    const occs = expandOccurrences(slots, events, lessons, FROM, TO);
    const kept = withoutFutureOfArchived(occs, new Set(['a']), '2028-01-15');
    expect(kept.filter((o) => o.studentId === 'a').every((o) => o.date < '2028-01-15')).toBe(true);
    expect(kept.filter((o) => o.studentId === 'a').length).toBe(occs.filter((o) => o.studentId === 'a' && o.date < '2028-01-15').length);
    expect(kept.filter((o) => o.studentId !== 'a')).toEqual(occs.filter((o) => o.studentId !== 'a'));
  });
});
