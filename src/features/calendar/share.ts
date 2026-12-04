import { query } from '@/db/db';
import type { CalendarEvent, Slot } from '@/db/schema';
import { today } from '@/domain/dates';

import { buildIcs } from './ics';

/** Current and future schedule as an .ics file download. */
export async function exportIcs() {
  const [slots, events, owners] = await Promise.all([
    query<Slot>('SELECT * FROM slots WHERE deleted = 0 AND (ends_on IS NULL OR ends_on >= ?)', [today()]),
    query<CalendarEvent>('SELECT * FROM events WHERE deleted = 0'),
    query<{ id: string; name: string; subject: string }>(
      `SELECT id, name, subject FROM students WHERE deleted = 0 AND archived = 0 UNION ALL SELECT id, name, subject FROM groups WHERE deleted = 0 AND archived = 0`,
    ),
  ]);
  const names = new Map(owners.map((o) => [o.id, o.subject ? `${o.name} – ${o.subject}` : o.name]));
  const text = buildIcs({ slots, events: events.filter((e) => e.slot_id || e.date >= today()), names });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([text], { type: 'text/calendar;charset=utf-8' }));
  a.download = 'lessonbook-schedule.ics';
  a.click();
  URL.revokeObjectURL(a.href);
}
