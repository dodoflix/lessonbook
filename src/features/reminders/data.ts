import { query } from '@/db/db';
import { addDays, toISODate } from '@/domain/dates';
import { loadOccurrences, type Occurrence } from '@/features/calendar/occurrences';

import { WINDOW_DAYS } from './plan';

const owner = (o: Occurrence) => (o.studentId ?? o.groupId)!;

export interface PlanInput {
  occurrences: Occurrence[];
  name: (o: Occurrence) => string | null;
  topic: (o: Occurrence) => string | null;
}

/** Everything the planner needs for the next WINDOW_DAYS: occurrences, owner names, each owner's latest topic. */
export async function loadPlanInput(now: number): Promise<PlanInput> {
  // From yesterday: a late session can end (and want its check-in) after midnight.
  const today = toISODate(new Date(now));
  const [occurrences, names, topics] = await Promise.all([
    loadOccurrences(addDays(today, -1), addDays(today, WINDOW_DAYS)),
    query<{ id: string; name: string }>(`SELECT id, name FROM students WHERE deleted = 0 UNION ALL SELECT id, name FROM groups WHERE deleted = 0`),
    query<{ owner: string; topic: string }>(
      `SELECT owner, topic FROM (
         SELECT COALESCE(student_id, group_id) AS owner, topic,
                ROW_NUMBER() OVER (PARTITION BY COALESCE(student_id, group_id) ORDER BY date DESC, COALESCE(start_time, '') DESC, created_at DESC) AS rn
         FROM lessons WHERE deleted = 0 AND status = 'done' AND topic <> '') WHERE rn = 1`, // taught lessons only, like Today's "Last: …"
    ),
  ]);
  const nameOf = new Map(names.map((n) => [n.id, n.name]));
  const topicOf = new Map(topics.map((x) => [x.owner, x.topic]));
  return { occurrences, name: (o) => nameOf.get(owner(o)) ?? null, topic: (o) => topicOf.get(owner(o)) ?? null };
}
