import type { CalendarEvent, Slot } from '@/db/schema';

import { buildIcs, fold } from '../ics';

const base = { updated_at: '', deleted: 0 as const };
const slot = (o: Partial<Slot>): Slot => ({ ...base, id: 's1', weekday: 2, start_time: '16:00', duration_min: 60, student_id: 'a', group_id: null, starts_on: '2026-12-01', ends_on: null, ...o });
const event = (o: Partial<CalendarEvent>): CalendarEvent => ({ ...base, id: 'e', slot_id: null, date: '2026-12-05', start_time: '10:00', duration_min: 30, student_id: 'a', group_id: null, status: 'scheduled', note: '', ...o });
const names = new Map([['a', 'Ayşe, Yılmaz; Math'], ['g', 'Year 7']]);
const now = new Date('2026-12-04T08:09:10Z');
const unfold = (s: string) => s.replace(/\r\n /g, '').split('\r\n');

describe('buildIcs', () => {
  it('writes a valid calendar with CRLF lines and escaped text', () => {
    const ics = buildIcs({ slots: [slot({})], events: [], names, now });
    expect(ics.startsWith('BEGIN:VCALENDAR\r\nVERSION:2.0\r\n')).toBe(true);
    expect(ics.endsWith('END:VCALENDAR\r\n')).toBe(true);
    expect(ics).not.toMatch(/[^\r]\n/);
    const lines = unfold(ics);
    expect(lines).toContain('SUMMARY:Ayşe\\, Yılmaz\\; Math');
    expect(lines).toContain('DTSTAMP:20261204T080910Z');
    expect(lines).toContain('DTSTART:20261201T160000');
    expect(lines).toContain('DTEND:20261201T170000');
    expect(lines).toContain('RRULE:FREQ=WEEKLY;BYDAY=TU');
    expect(lines.filter((l) => l.startsWith('EXDATE'))).toEqual([]);
  });

  it('starts the series on its first matching weekday and ends it with a floating UNTIL', () => {
    const lines = unfold(buildIcs({ slots: [slot({ weekday: 4, ends_on: '2027-01-31', start_time: '23:30', duration_min: 60 })], events: [], names, now }));
    expect(lines).toContain('DTSTART:20261203T233000');
    expect(lines).toContain('DTEND:20261204T003000');
    expect(lines).toContain('RRULE:FREQ=WEEKLY;BYDAY=TH;UNTIL=20270131T235959');
  });

  it('turns cancelled and moved occurrences into EXDATEs; moved and one-off sessions become VEVENTs', () => {
    const events = [
      event({ id: 's1:2026-12-08', slot_id: 's1', date: '2026-12-08', start_time: '16:00', status: 'cancelled' }),
      event({ id: 's1:2026-12-15', slot_id: 's1', date: '2026-12-16', start_time: '11:00', duration_min: 45 }),
      event({ id: 'one', date: '2026-12-05' }),
      event({ id: 'one-cancelled', date: '2026-12-06', status: 'cancelled' }),
    ];
    const lines = unfold(buildIcs({ slots: [slot({})], events, names, now }));
    expect(lines.filter((l) => l.startsWith('EXDATE'))).toEqual(['EXDATE:20261208T160000', 'EXDATE:20261215T160000']);
    expect(lines.filter((l) => l === 'BEGIN:VEVENT')).toHaveLength(3);
    expect(lines).toContain('UID:s1:2026-12-15@lessonbook');
    expect(lines).toContain('DTSTART:20261216T110000');
    expect(lines).toContain('DTEND:20261216T114500');
    expect(lines).toContain('UID:one@lessonbook');
    expect(lines.join()).not.toContain('one-cancelled');
  });

  it('skips archived owners, deleted rows and overrides outside the series span', () => {
    const lines = unfold(
      buildIcs({
        slots: [slot({ id: 'x', student_id: 'zzz' }), slot({ id: 'del', deleted: 1 }), slot({ ends_on: '2026-12-07' })],
        events: [event({ id: 's1:2026-12-15', slot_id: 's1', date: '2026-12-16', start_time: '11:00' }), event({ id: 'del', deleted: 1 })],
        names,
        now,
      }),
    );
    expect(lines.filter((l) => l === 'BEGIN:VEVENT')).toHaveLength(1);
    expect(lines.filter((l) => l.startsWith('EXDATE'))).toEqual([]);
  });
});

describe('fold', () => {
  it('limits lines to 75 octets without splitting multi-byte characters', () => {
    const folded = fold(`SUMMARY:${'ş'.repeat(80)}`);
    const parts = folded.split('\r\n');
    expect(parts.length).toBeGreaterThan(1);
    for (const p of parts) expect(new TextEncoder().encode(p).length).toBeLessThanOrEqual(75);
    expect(folded.replace(/\r\n /g, '')).toBe(`SUMMARY:${'ş'.repeat(80)}`);
  });
  it('leaves short lines alone', () => expect(fold('A:b')).toBe('A:b'));
});
