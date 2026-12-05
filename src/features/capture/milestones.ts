import { first } from '@/db/db';
import { type Celebration } from '@/ui/celebrate';

/** Lesson totals that get a bigger moment. */
const MILESTONES = [10, 50, 100, 250, 500, 1000];

/** Which celebration a freshly saved lesson earns: syllabus complete > milestone > plain. `added` = lessons it stands for; a block of several can jump over a round total, which still counts. */
export function pickCelebration(name: string, totalDone: number, syllabusDone: boolean, added = 1): Celebration {
  if (syllabusDone) return { kind: 'syllabus', name };
  const milestone = MILESTONES.find((m) => m > totalDone - added && m <= totalDone);
  if (milestone) return { kind: 'milestone', count: milestone };
  return { kind: 'lesson', name };
}

/** Count what the saved lesson completed (cheap: two sums) and pick the celebration. Lessons are tallied by `lesson_count`, like every other lesson total. */
export async function celebrationFor(name: string, owner: { col: 'student_id' | 'group_id'; id: string }, tickedSyllabus: boolean, added = 1): Promise<Celebration> {
  const done = await first<{ n: number }>(`SELECT COALESCE(SUM(COALESCE(lesson_count, 1)), 0) AS n FROM lessons WHERE deleted = 0 AND status = 'done'`);
  let complete = false;
  if (tickedSyllabus) {
    const left = await first<{ n: number; total: number }>(
      `SELECT SUM(covered_on IS NULL) AS n, COUNT(*) AS total FROM syllabus_items WHERE deleted = 0 AND ${owner.col} = ?`,
      [owner.id],
    );
    complete = !!left && left.n === 0 && left.total >= 3;
  }
  return pickCelebration(name, done?.n ?? 0, complete, added);
}
