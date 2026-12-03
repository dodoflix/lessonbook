/**
 * iCalendar (RFC 5545) export of the schedule. Times are written "floating" (no TZID, no Z): a
 * lesson at 16:00 stays 16:00 on whatever device imports it, which matches how the app stores
 * wall-clock times and avoids DST bookkeeping. Series become one VEVENT with RRULE (UNTIL = last day,
 * floating too); cancelled or moved occurrences are EXDATEs and moved/one-off sessions are plain VEVENTs.
 */
import type { CalendarEvent, Slot } from '@/db/schema';
import { addDays, isoWeekday } from '@/domain/dates';

import { minutes, originalDate } from './occurrences';

const BYDAY = ['MO', 'TU', 'WE', 'TH', 'FR', 'SA', 'SU'];
const utf8 = new TextEncoder();
const p2 = (n: number) => String(n).padStart(2, '0');

const escapeText = (s: string) => s.replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n');

/** Fold to ≤ 75 octets per line (UTF-8, never splitting a character); continuation lines start with a space. */
export function fold(line: string): string {
  const out: string[] = [];
  let cur = '';
  let bytes = 0;
  for (const ch of line) {
    const n = utf8.encode(ch).length;
    if (bytes + n > (out.length ? 74 : 75)) {
      out.push(cur);
      cur = '';
      bytes = 0;
    }
    cur += ch;
    bytes += n;
  }
  out.push(cur);
  return out.join('\r\n ');
}

/** Floating date-time 'YYYYMMDDTHHMMSS'; a time past midnight rolls into the next date. */
function local(date: string, time: string, plusMin = 0): string {
  const total = minutes(time) + plusMin;
  const d = addDays(date, Math.floor(total / 1440)).replace(/-/g, '');
  const m = ((total % 1440) + 1440) % 1440;
  return `${d}T${p2(Math.floor(m / 60))}${p2(m % 60)}00`;
}

const utcStamp = (d: Date) => d.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');

export interface IcsInput {
  slots: Slot[];
  events: CalendarEvent[];
  /** Display name per owner id; sessions of owners missing here (archived/deleted) are skipped. */
  names: Map<string, string>;
  now?: Date;
}

export function buildIcs({ slots, events, names, now = new Date() }: IcsInput): string {
  const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Lessonbook//Schedule//EN', 'CALSCALE:GREGORIAN'];
  const stamp = utcStamp(now);
  const summary = (o: { student_id: string | null; group_id: string | null }) => names.get((o.student_id ?? o.group_id)!);
  const vevent = (uid: string, name: string, date: string, time: string, durationMin: number, extra: string[] = []) =>
    lines.push('BEGIN:VEVENT', `UID:${uid}@lessonbook`, `DTSTAMP:${stamp}`, `SUMMARY:${escapeText(name)}`, `DTSTART:${local(date, time)}`, `DTEND:${local(date, time, durationMin)}`, ...extra, 'END:VEVENT');

  const live = events.filter((e) => !e.deleted);
  for (const s of slots) {
    const name = summary(s);
    if (s.deleted || !name || (s.ends_on !== null && s.ends_on < s.starts_on)) continue;
    const first = addDays(s.starts_on, (s.weekday - isoWeekday(s.starts_on) + 7) % 7);
    if (s.ends_on !== null && first > s.ends_on) continue;
    const inSpan = (d: string) => d >= s.starts_on && (s.ends_on === null || d <= s.ends_on);
    const mine = live.filter((e) => e.slot_id === s.id && e.id === `${s.id}:${originalDate(e.id)}` && inSpan(originalDate(e.id)));
    const moved = (e: CalendarEvent) => e.status === 'cancelled' || e.date !== originalDate(e.id) || (e.start_time ?? s.start_time) !== s.start_time || e.duration_min !== s.duration_min;
    const rule = `RRULE:FREQ=WEEKLY;BYDAY=${BYDAY[s.weekday - 1]}${s.ends_on ? `;UNTIL=${s.ends_on.replace(/-/g, '')}T235959` : ''}`;
    const exdates = mine.filter(moved).map((e) => `EXDATE:${local(originalDate(e.id), s.start_time)}`);
    vevent(s.id, name, first, s.start_time, s.duration_min, [rule, ...exdates]);
    for (const e of mine) if (moved(e) && e.status === 'scheduled') vevent(e.id, summary(e) ?? name, e.date, e.start_time ?? s.start_time, e.duration_min);
  }
  for (const e of live) {
    const name = summary(e);
    if (!e.slot_id && name && e.status === 'scheduled' && e.start_time) vevent(e.id, name, e.date, e.start_time, e.duration_min);
  }
  lines.push('END:VCALENDAR');
  return `${lines.map(fold).join('\r\n')}\r\n`;
}
