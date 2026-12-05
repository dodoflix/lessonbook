import type { Attendance, GroupBilling, Lesson, Payment } from "@/db/schema";
import { lessonAmountCents, lessonsIn } from "./money";

/** A billing account: a student or a group (school, centre) that pays. */
export type Account =
  | { studentId: string; groupId?: undefined }
  | { groupId: string; studentId?: undefined };
export type Charge = Account & { cents: number };

export interface ChargeContext {
  /** Current billing mode of the lesson's group (ignored for student lessons); only used when the lesson has no `billing` snapshot of its own. */
  billing?: GroupBilling;
  /** Attendance rows recorded for this lesson. */
  attendance?: Pick<Attendance, "student_id" | "status">[];
  /** Current member ids of the lesson's group; billed when no attendance was recorded. */
  memberIds?: string[];
}

type ChargeableLesson = Pick<
  Lesson,
  | "student_id"
  | "group_id"
  | "duration_min"
  | "lesson_count"
  | "status"
  | "billable"
  | "rate_cents"
> &
  Partial<Pick<Lesson, "billing">>;

/** Who owes what for one lesson. Cancelled and unbillable lessons (billable = 0, incl. unbilled no-shows) charge nothing. */
export function lessonCharges(
  lesson: ChargeableLesson,
  ctx: ChargeContext = {},
): Charge[] {
  if (lesson.status === "cancelled" || !lesson.billable) return [];
  const cents = lessonAmountCents(lesson);
  if (lesson.student_id) return [{ studentId: lesson.student_id, cents }];
  if (!lesson.group_id) return [];
  // The lesson's own mode wins; the group's current mode only covers rows synced from an app version that lacks the column.
  if ((lesson.billing ?? ctx.billing) !== "per_student")
    return [{ groupId: lesson.group_id, cents }];
  const attendance = ctx.attendance ?? [];
  const students = attendance.length
    ? attendance
        .filter((a) => a.status === "present" || a.status === "late")
        .map((a) => a.student_id)
    : (ctx.memberIds ?? []);
  return students.map((studentId) => ({ studentId, cents }));
}

export const accountKey = (a: Account) =>
  a.studentId ? `s:${a.studentId}` : `g:${a.groupId}`;

export interface Range {
  from: string; // 'YYYY-MM-DD', inclusive
  to: string; // inclusive
}

export interface AccountSummary {
  account: Account;
  billedCents: number; // in range
  receivedCents: number; // in range
  /** All-time billed − received; positive = owed to the teacher. */
  balanceCents: number;
  /** All-time billed and received, from which the balance is derived. */
  totalBilledCents: number;
  totalReceivedCents: number;
  minutes: number; // taught in range
  lessons: number; // taught in range
}

export interface Summary {
  billedCents: number;
  receivedCents: number;
  /** Sum of positive all-time balances: what is still owed, ignoring prepaid credit. */
  outstandingCents: number;
  minutes: number;
  lessons: number;
  accounts: AccountSummary[];
}

/**
 * Totals for `range`, plus every account's all-time balance. `lessons`/`payments` must be
 * everything (not pre-filtered by range); `charges` maps lesson id → lessonCharges(...).
 * Only 'done' lessons count as taught time; billed no-shows add money but not hours.
 */
export function summarize(
  lessons: Pick<Lesson, "id" | "date" | "duration_min" | "status" | "lesson_count">[],
  charges: Record<string, Charge[]>,
  payments: Pick<
    Payment,
    "student_id" | "group_id" | "date" | "amount_cents"
  >[],
  range: Range,
): Summary {
  const byKey = new Map<string, AccountSummary>();
  const get = (account: Account) => {
    const key = accountKey(account);
    let a = byKey.get(key);
    if (!a) {
      a = {
        account,
        billedCents: 0,
        receivedCents: 0,
        balanceCents: 0,
        totalBilledCents: 0,
        totalReceivedCents: 0,
        minutes: 0,
        lessons: 0,
      };
      byKey.set(key, a);
    }
    return a;
  };
  const inRange = (date: string) => date >= range.from && date <= range.to;
  const s: Summary = {
    billedCents: 0,
    receivedCents: 0,
    outstandingCents: 0,
    minutes: 0,
    lessons: 0,
    accounts: [],
  };

  for (const l of lessons) {
    const inside = inRange(l.date);
    const taught = inside && l.status === "done";
    if (taught) {
      s.minutes += l.duration_min;
      s.lessons += lessonsIn(l);
    }
    for (const { cents, ...account } of charges[l.id] ?? []) {
      const a = get(account as Account);
      a.totalBilledCents += cents;
      if (!inside) continue;
      a.billedCents += cents;
      s.billedCents += cents;
      if (taught) {
        a.minutes += l.duration_min;
        a.lessons += lessonsIn(l);
      }
    }
  }
  for (const p of payments) {
    // Payday payments (no payer account) settle a whole period; they never touch per-account balances.
    if (p.student_id || p.group_id) {
      const a = get(
        p.student_id ? { studentId: p.student_id } : { groupId: p.group_id! },
      );
      a.totalReceivedCents += p.amount_cents;
      if (inRange(p.date)) a.receivedCents += p.amount_cents;
    }
    if (inRange(p.date)) s.receivedCents += p.amount_cents;
  }
  for (const a of byKey.values()) {
    a.balanceCents = a.totalBilledCents - a.totalReceivedCents;
    s.outstandingCents += Math.max(0, a.balanceCents);
  }
  s.accounts = [...byKey.values()];
  return s;
}

/** Sum of all charges of lessons dated within `range`. */
export function earnedIn(lessons: Pick<Lesson, "id" | "date">[], charges: Record<string, Charge[]>, range: Range): number {
  let cents = 0;
  for (const l of lessons) {
    if (l.date < range.from || l.date > range.to) continue;
    for (const c of charges[l.id] ?? []) cents += c.cents;
  }
  return cents;
}
