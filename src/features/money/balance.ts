import { useMemo } from "react";

import type { Attendance, Group, GroupBilling, Lesson, Payment, Student } from "@/db/schema";
import { query, useQuery } from "@/db/db";
import { useSettings } from "@/db/settings";
import { t } from "@/i18n";
import {
  type Account,
  type AccountSummary,
  type Charge,
  accountKey,
  earnedIn,
  lessonCharges,
  summarize,
} from "@/domain/charges";
import { resolvePaydays } from "@/domain/payday";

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

const SQL = {
  lessons: "SELECT * FROM lessons WHERE deleted = 0 ORDER BY date, start_time",
  attendance: "SELECT lesson_id, student_id, status FROM attendance WHERE deleted = 0",
  members: `SELECT m.group_id, m.student_id FROM group_members m
     JOIN students s ON s.id = m.student_id AND s.deleted = 0 WHERE m.deleted = 0`,
  payments: "SELECT * FROM payments WHERE deleted = 0 ORDER BY date DESC, updated_at DESC",
  students: "SELECT * FROM students WHERE deleted = 0",
  groups: "SELECT * FROM groups WHERE deleted = 0",
};

export function buildLedger(
  lessons: Lesson[],
  attendance: Pick<Attendance, "lesson_id" | "student_id" | "status">[],
  members: { group_id: string; student_id: string }[],
  payments: Payment[],
  students: Student[],
  groups: Group[],
  paydayDay: number,
): Ledger {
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
    payments: resolvePaydays(payments, paydayDay, (range) => earnedIn(lessons, charges, range)),
    students: new Map(students.map((s) => [s.id, s])),
    groups: groupMap,
  };
}

/** Live ledger; undefined while loading. Small data (one teacher), so we load it whole and charge in memory. */
export function useLedger(): Ledger | undefined {
  const { paydayDay } = useSettings();
  const lessons = useQuery<Lesson>(SQL.lessons);
  const attendance = useQuery<Attendance>(SQL.attendance);
  const members = useQuery<{ group_id: string; student_id: string }>(SQL.members);
  const payments = useQuery<Payment>(SQL.payments);
  const students = useQuery<Student>(SQL.students);
  const groups = useQuery<Group>(SQL.groups);

  return useMemo(
    () =>
      lessons && attendance && members && payments && students && groups
        ? buildLedger(lessons, attendance, members, payments, students, groups, paydayDay)
        : undefined,
    [lessons, attendance, members, payments, students, groups, paydayDay],
  );
}

/** The same ledger once, for work outside React (settling paydays). */
export async function loadLedger(paydayDay: number): Promise<Ledger> {
  const [lessons, attendance, members, payments, students, groups] = await Promise.all([
    query<Lesson>(SQL.lessons),
    query<Attendance>(SQL.attendance),
    query<{ group_id: string; student_id: string }>(SQL.members),
    query<Payment>(SQL.payments),
    query<Student>(SQL.students),
    query<Group>(SQL.groups),
  ]);
  return buildLedger(lessons, attendance, members, payments, students, groups, paydayDay);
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
    archived: !!row?.archived,
  };
}

export function allTime(ledger: Ledger) {
  return summarize(ledger.lessons, ledger.charges, ledger.payments, ALL);
}

/** billed − paid for one account; positive = owed to the teacher. undefined while loading and in payday mode (nobody owes the teacher individually). */
export function useAccountBalance(
  account: { studentId: string } | { groupId: string },
) {
  const ledger = useLedger();
  const { payMode } = useSettings();
  const key = accountKey(account as Account);
  return useMemo(() => {
    if (!ledger || payMode === "payday") return undefined;
    const a = allTime(ledger).accounts.find(
      (x) => accountKey(x.account) === key,
    );
    return {
      billedCents: a?.totalBilledCents ?? 0,
      paidCents: a?.totalReceivedCents ?? 0,
      balanceCents: a?.balanceCents ?? 0,
    };
  }, [ledger, key, payMode]);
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

/** Offered in the payment picker: every active account, and an archived one only while it still has a balance to settle (owed or in credit). A per-student group never pays itself (its students do), unless it still holds a balance from billing as a whole. */
export const isPayable = (row: { archived: 0 | 1; billing?: GroupBilling }, balanceCents: number) => balanceCents !== 0 || (!row.archived && row.billing !== "per_student");
