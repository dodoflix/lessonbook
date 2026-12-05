/** Pure helpers for the People & Progress slice (no DB, no React). */
import type { AttendanceStatus, HomeworkStatus, LessonStatus } from '@/db/schema';
import { addDays, endOfMonth, startOfMonth } from '@/domain/dates';
import { localeTag } from '@/i18n';

/** What the student did in a lesson: their attendance row (group lessons) or the lesson status itself. A no-show means nobody came, whatever the rows (kept for billing) say; an explicit excuse stays an excuse. */
export function effectiveAttendance(l: { status: LessonStatus; att?: AttendanceStatus | null }): AttendanceStatus | null {
  if (l.status === 'cancelled') return null;
  if (l.status === 'no_show') return l.att === 'excused' ? 'excused' : 'absent';
  return l.att ?? 'present';
}

/** Attended = present or late; excused and cancelled lessons do not count against the student. `weights[i]` = lessons row i stands for (default 1). */
export function attendanceStats(statuses: (AttendanceStatus | null)[], weights?: number[]) {
  const sum = (match: (s: AttendanceStatus | null) => boolean) => statuses.reduce((n, s, i) => (match(s) ? n + (weights?.[i] ?? 1) : n), 0);
  const attended = sum((s) => s === 'present' || s === 'late');
  const total = attended + sum((s) => s === 'absent');
  return { attended, total, rate: total ? attended / total : null };
}

/** Share of set homework completed (partial counts half); null when none was checked. */
export function homeworkRate(statuses: (HomeworkStatus | null)[]): number | null {
  const known = statuses.filter((s): s is HomeworkStatus => s !== null);
  if (!known.length) return null;
  return known.reduce((n, s) => n + (s === 'done' ? 1 : s === 'partial' ? 0.5 : 0), 0) / known.length;
}

export function syllabusProgress(items: { covered_on: string | null }[]) {
  const covered = items.filter((i) => i.covered_on).length;
  return { covered, total: items.length, ratio: items.length ? covered / items.length : 0 };
}

/** Sort key that lands between two neighbours (either may be missing). */
export function positionBetween(before?: number, after?: number): number {
  if (before === undefined) return after === undefined ? 1 : after - 1;
  return after === undefined ? before + 1 : (before + after) / 2;
}

export const scorePct = (a: { score: number; max_score: number }) => (a.max_score > 0 ? (a.score / a.max_score) * 100 : 0);

/** Latest percentage vs the average of the earlier ones (oldest first). */
export function scoreTrend(pcts: number[]): 'up' | 'down' | 'flat' | null {
  if (pcts.length < 2) return null;
  const prev = pcts.slice(0, -1);
  const diff = pcts[pcts.length - 1] - prev.reduce((a, b) => a + b, 0) / prev.length;
  return diff >= 3 ? 'up' : diff <= -3 ? 'down' : 'flat';
}

/** Locale number with at most one decimal (scores). */
export const num = (n: number) => n.toLocaleString(localeTag(), { maximumFractionDigits: 1 });

/** `tel:` or `mailto:` link for a phone/email string; null when empty. */
export function contactUrl(value: string): string | null {
  const v = value.trim();
  if (!v) return null;
  return v.includes('@') ? `mailto:${v}` : `tel:${v.replace(/[^\d+]/g, '')}`;
}

export type PeriodKind = 'month' | 'last' | 'term' | 'all';
export interface Period {
  kind: PeriodKind;
  from: string | null;
  to: string | null;
}

export function periodRange(kind: PeriodKind, now: string): Period {
  if (kind === 'month') return { kind, from: startOfMonth(now), to: endOfMonth(now) };
  if (kind === 'last') {
    const from = startOfMonth(addDays(startOfMonth(now), -1));
    return { kind, from, to: endOfMonth(from) };
  }
  if (kind === 'term') return { kind, from: addDays(now, -89), to: now };
  return { kind, from: null, to: null };
}

export const inPeriod = (date: string, p: Period) => (!p.from || date >= p.from) && (!p.to || date <= p.to);
