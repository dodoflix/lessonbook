import { useMemo } from "react";

import type { Attendance, Group, Lesson, Payment, Student } from "@/db/schema";
import { useQuery } from "@/db/db";
import { t } from "@/i18n";
import {
  type Account,
  type AccountSummary,
  type Charge,
  accountKey,
  lessonCharges,
  summarize,
} from "@/domain/charges";

/** Everything the money screens derive from: lessons with their charges, payments, and who is who. */
export interface Ledger {
  lessons: Lesson[];
  charges: Record<string, Charge[]>; // by lesson id
  payments: Payment[];
  students: Map<string, Student>;
  groups: Map<string, Group>;
}

function groupBy<T>(rows: T[], key: (r: T) => string) {
  const m = new Map<string, T[]>();
  for (const r of rows) {
    const k = key(r);
    const list = m.get(k);
    if (list) list.push(r);
    else m.set(k, [r]);
  }
  return m;
}

const ALL = { from: "0000-01-01", to: "9999-12-31" };

/** Live ledger; undefined while loading. Small data (one teacher), so we load it whole and charge in memory. */
export function useLedger(): Ledger | undefined {
  const lessons = useQuery<Lesson>(
    "SELECT * FROM lessons WHERE deleted = 0 ORDER BY date, start_time",
  );
  const attendance = useQuery<Attendance>(
    "SELECT lesson_id, student_id, status FROM attendance WHERE deleted = 0",
  );
  const members = useQuery<{ group_id: string; student_id: string }>(
    `SELECT m.group_id, m.student_id FROM group_members m
     JOIN students s ON s.id = m.student_id AND s.deleted = 0 WHERE m.deleted = 0`,
  );
  const payments = useQuery<Payment>(
    "SELECT * FROM payments WHERE deleted = 0 ORDER BY date DESC, updated_at DESC",
  );
  const students = useQuery<Student>(
    "SELECT * FROM students WHERE deleted = 0",
  );
  const groups = useQuery<Group>("SELECT * FROM groups WHERE deleted = 0");

  return useMemo(() => {
    if (
      !lessons ||
      !attendance ||
      !members ||
      !payments ||
      !students ||
      !groups
    )
      return undefined;
    const groupMap = new Map(groups.map((g) => [g.id, g]));
    const attendanceBy = groupBy(attendance, (a) => a.lesson_id);
    const membersBy = groupBy(members, (m) => m.group_id);
    const charges: Record<string, Charge[]> = {};
    for (const l of lessons) {
      charges[l.id] = lessonCharges(l, {
        billing: l.group_id ? groupMap.get(l.group_id)?.billing : undefined,
        attendance: attendanceBy.get(l.id),
        memberIds: membersBy.get(l.group_id ?? "")?.map((m) => m.student_id),
      });
    }
    return {
      lessons,
      charges,
      payments,
      students: new Map(students.map((s) => [s.id, s])),
      groups: groupMap,
    };
  }, [lessons, attendance, members, payments, students, groups]);
}

/** Display facts for an account; a deleted student/group falls back to a neutral label. */
export function accountInfo(
  ledger: Pick<Ledger, "students" | "groups">,
  a: Account,
) {
  const row = a.studentId
    ? ledger.students.get(a.studentId)
    : ledger.groups.get(a.groupId!);
  return {
    id: (a.studentId ?? a.groupId)!,
    name: row?.name ?? t("money.removed"),
    avatar: (a.studentId && (row as Student | undefined)?.avatar) || null,
    color: row?.color ?? 0,
    isGroup: !a.studentId,
  };
}

export function allTime(ledger: Ledger) {
  return summarize(ledger.lessons, ledger.charges, ledger.payments, ALL);
}

/** billed − paid for one account; positive = owed to the teacher. */
export function useAccountBalance(
  account: { studentId: string } | { groupId: string },
) {
  const ledger = useLedger();
  const key = accountKey(account as Account);
  return useMemo(() => {
    if (!ledger) return undefined;
    const a = allTime(ledger).accounts.find(
      (x) => accountKey(x.account) === key,
    );
    return {
      billedCents: a?.totalBilledCents ?? 0,
      paidCents: a?.totalReceivedCents ?? 0,
      balanceCents: a?.balanceCents ?? 0,
    };
  }, [ledger, key]);
}

export type Balance = AccountSummary & ReturnType<typeof accountInfo>;

/** Every account with any billing or payments, largest balance first. */
export function useBalances(): Balance[] | undefined {
  const ledger = useLedger();
  return useMemo(
    () =>
      ledger &&
      allTime(ledger)
        .accounts.filter(
          (a) => a.totalBilledCents !== 0 || a.totalReceivedCents !== 0,
        )
        .map((a) => ({ ...a, ...accountInfo(ledger, a.account) }))
        .sort((a, b) => b.balanceCents - a.balanceCents),
    [ledger],
  );
}
