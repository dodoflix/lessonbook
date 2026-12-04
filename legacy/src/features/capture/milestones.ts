import { first } from '@/db/db';
import { type Celebration } from '@/ui/celebrate';

/** Lesson totals that get a bigger moment. */
const MILESTONES = [10, 50, 100, 250, 500, 1000];

/** Which celebration a freshly saved lesson earns: syllabus complete > milestone > plain. */
export function pickCelebration(name: string, totalDone: number, syllabusDone: boolean): Celebration {
  if (syllabusDone) return { kind: 'syllabus', name };
  if (MILESTONES.includes(totalDone)) return { kind: 'milestone', count: totalDone };
  return { kind: 'lesson', name };
}

/** Count what the saved lesson completed (cheap: two COUNTs) and pick the celebration. */
export async function celebrationFor(name: string, owner: { col: 'student_id' | 'group_id'; id: string }, tickedSyllabus: boolean): Promise<Celebration> {
  const done = await first<{ n: number }>(`SELECT COUNT(*) AS n FROM lessons WHERE deleted = 0 AND status = 'done'`);
  let complete = false;
  if (tickedSyllabus) {
    const left = await first<{ n: number; total: number }>(
      `SELECT SUM(covered_on IS NULL) AS n, COUNT(*) AS total FROM syllabus_items WHERE deleted = 0 AND ${owner.col} = ?`,
      [owner.id],
    );
    complete = !!left && left.n === 0 && left.total >= 3;
  }
  return pickCelebration(name, done?.n ?? 0, complete);
}
