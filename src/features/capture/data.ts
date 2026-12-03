import type { GroupBilling } from '@/db/schema';
import { useQuery } from '@/db/db';
import { compareNames } from '@/i18n/search';

/** A student or a group: whoever a lesson or slot belongs to. Ids are UUIDs, so unique across both. */
export interface Owner {
  kind: 'student' | 'group';
  id: string;
  name: string;
  subject: string;
  color: number;
  avatar: string | null; // character JSON (students only)
  rate_cents: number | null;
  billing: GroupBilling | null;
  archived: 0 | 1;
  last: string | null; // date of the latest lesson
}

export const ownerId = (x: { student_id: string | null; group_id: string | null }) => (x.student_id ?? x.group_id)!;
export const ownerCols = (o: Owner) => (o.kind === 'student' ? { student_id: o.id, group_id: null } : { student_id: null, group_id: o.id });

/** Every non-deleted student and group (archived included; pickers hide them), most recently taught first. */
export function useOwners(): Owner[] | undefined {
  const rows = useQuery<Owner>(
    `SELECT o.*, ll.last AS last FROM (
       SELECT 'student' AS kind, id, name, subject, color, avatar, rate_cents, NULL AS billing, archived FROM students WHERE deleted = 0
       UNION ALL
       SELECT 'group', id, name, subject, color, NULL, rate_cents, billing, archived FROM groups WHERE deleted = 0
     ) o LEFT JOIN (
       SELECT COALESCE(student_id, group_id) AS owner_id, MAX(date) AS last FROM lessons WHERE deleted = 0 GROUP BY owner_id
     ) ll ON ll.owner_id = o.id`,
  );
  return rows && [...rows].sort((a, b) => (b.last ?? '').localeCompare(a.last ?? '') || compareNames(a.name, b.name));
}
