import { type Charge, lessonCharges, summarize } from "../charges";

const base = {
  student_id: null,
  group_id: null,
  duration_min: 60,
  lesson_count: null,
  status: "done",
  billable: 1,
  rate_cents: 3500,
} as const;
const student = { ...base, student_id: "s1" };
const group = { ...base, group_id: "g1" };

describe("lessonCharges", () => {
  it("charges a student lesson by duration, rounded to whole cents", () => {
    expect(lessonCharges(student)).toEqual([{ studentId: "s1", cents: 3500 }]);
    expect(lessonCharges({ ...student, duration_min: 45 })).toEqual([
      { studentId: "s1", cents: 2625 },
    ]);
    expect(
      lessonCharges({ ...student, duration_min: 50, rate_cents: 3333 }),
    ).toEqual([{ studentId: "s1", cents: 2778 }]);
  });

  it("charges nothing for cancelled or unbillable lessons", () => {
    expect(lessonCharges({ ...student, status: "cancelled" })).toEqual([]);
    expect(lessonCharges({ ...student, billable: 0 })).toEqual([]);
    expect(
      lessonCharges({ ...group, status: "cancelled" }, { billing: "group" }),
    ).toEqual([]);
  });

  it("charges a no-show only when billable", () => {
    expect(
      lessonCharges({ ...student, status: "no_show", billable: 1 }),
    ).toEqual([{ studentId: "s1", cents: 3500 }]);
    expect(
      lessonCharges({ ...student, status: "no_show", billable: 0 }),
    ).toEqual([]);
  });

  it("charges the group once under group billing, whatever the attendance", () => {
    const ctx = {
      billing: "group" as const,
      attendance: [{ student_id: "a", status: "absent" as const }],
      memberIds: ["a", "b"],
    };
    expect(lessonCharges(group, ctx)).toEqual([{ groupId: "g1", cents: 3500 }]);
  });

  it("the lesson's own billing mode beats the group's current one; the group's applies only without it", () => {
    const attendance = [{ student_id: "a", status: "present" as const }];
    const ctx = { attendance, memberIds: ["a"] };
    expect(lessonCharges({ ...group, billing: "group" }, { ...ctx, billing: "per_student" })).toEqual([{ groupId: "g1", cents: 3500 }]);
    expect(lessonCharges({ ...group, billing: "per_student" }, { ...ctx, billing: "group" })).toEqual([{ studentId: "a", cents: 3500 }]);
    expect(lessonCharges({ ...group, billing: null }, { ...ctx, billing: "per_student" })).toEqual([{ studentId: "a", cents: 3500 }]);
  });

  it("charges attending students under per_student billing; late counts, absent/excused do not", () => {
    const attendance = [
      { student_id: "a", status: "present" as const },
      { student_id: "b", status: "late" as const },
      { student_id: "c", status: "absent" as const },
      { student_id: "d", status: "excused" as const },
    ];
    expect(
      lessonCharges(
        { ...group, duration_min: 45 },
        {
          billing: "per_student",
          attendance,
          memberIds: ["a", "b", "c", "d", "e"],
        },
      ),
    ).toEqual([
      { studentId: "a", cents: 2625 },
      { studentId: "b", cents: 2625 },
    ]);
  });

  it("charges every current member when per_student lesson has no attendance rows", () => {
    expect(
      lessonCharges(group, {
        billing: "per_student",
        attendance: [],
        memberIds: ["a", "b"],
      }),
    ).toEqual([
      { studentId: "a", cents: 3500 },
      { studentId: "b", cents: 3500 },
    ]);
  });

  it("charges nobody when everyone was absent", () => {
    const attendance = [{ student_id: "a", status: "absent" as const }];
    expect(
      lessonCharges(group, {
        billing: "per_student",
        attendance,
        memberIds: ["a"],
      }),
    ).toEqual([]);
  });

  it("charges no-show group lessons under per_student only when billable", () => {
    const ctx = { billing: "per_student" as const, memberIds: ["a"] };
    expect(
      lessonCharges({ ...group, status: "no_show", billable: 0 }, ctx),
    ).toEqual([]);
    expect(lessonCharges({ ...group, status: "no_show" }, ctx)).toEqual([
      { studentId: "a", cents: 3500 },
    ]);
  });
});

describe("lesson-based charges", () => {
  it("charges rate per lesson × count, ignoring duration", () => {
    expect(
      lessonCharges({ ...student, rate_cents: 25000, lesson_count: 2, duration_min: 80 }),
    ).toEqual([{ studentId: "s1", cents: 50000 }]);
  });

  it("keeps hourly and lesson-based lessons side by side in one history", () => {
    const hourly = lessonCharges({ ...student, duration_min: 90, rate_cents: 4000 });
    const perLesson = lessonCharges({ ...student, rate_cents: 2500, lesson_count: 3, duration_min: 120 });
    expect(hourly).toEqual([{ studentId: "s1", cents: 6000 }]);
    expect(perLesson).toEqual([{ studentId: "s1", cents: 7500 }]);
  });

  it("charges the group once under group billing", () => {
    expect(
      lessonCharges({ ...group, rate_cents: 10000, lesson_count: 2 }, { billing: "group" }),
    ).toEqual([{ groupId: "g1", cents: 20000 }]);
  });

  it("charges each attending student the full count under per_student billing", () => {
    const attendance = [
      { student_id: "a", status: "present" as const },
      { student_id: "b", status: "absent" as const },
      { student_id: "c", status: "late" as const },
    ];
    expect(
      lessonCharges(
        { ...group, rate_cents: 2000, lesson_count: 2 },
        { billing: "per_student", attendance },
      ),
    ).toEqual([
      { studentId: "a", cents: 4000 },
      { studentId: "c", cents: 4000 },
    ]);
  });

  it("still skips cancelled and unbillable lessons", () => {
    expect(lessonCharges({ ...student, lesson_count: 2, status: "cancelled" })).toEqual([]);
    expect(lessonCharges({ ...student, lesson_count: 2, billable: 0 })).toEqual([]);
  });
});

describe("summarize", () => {
  const lessons = [
    { id: "l0", date: "2026-02-27", duration_min: 60, status: "done" as const, lesson_count: null },
    { id: "l1", date: "2026-03-02", duration_min: 60, status: "done" as const, lesson_count: null },
    { id: "l2", date: "2026-03-09", duration_min: 45, status: "done" as const, lesson_count: null },
    {
      id: "l3",
      date: "2026-03-10",
      duration_min: 60,
      status: "no_show" as const,
      lesson_count: null,
    },
    {
      id: "l4",
      date: "2026-03-11",
      duration_min: 60,
      status: "cancelled" as const,
      lesson_count: null,
    },
  ];
  const charges: Record<string, Charge[]> = {
    l0: [{ studentId: "s1", cents: 3000 }],
    l1: [{ studentId: "s1", cents: 3000 }],
    l2: [{ groupId: "g1", cents: 2625 }],
    l3: [{ studentId: "s1", cents: 3000 }],
  };
  const payments = [
    {
      student_id: "s1",
      group_id: null,
      date: "2026-02-28",
      amount_cents: 1000,
    },
    {
      student_id: "s1",
      group_id: null,
      date: "2026-03-05",
      amount_cents: 2000,
    },
    {
      student_id: null,
      group_id: "g1",
      date: "2026-03-20",
      amount_cents: 3000,
    },
  ];
  const s = summarize(lessons, charges, payments, {
    from: "2026-03-01",
    to: "2026-03-31",
  });
  const acc = (key: "studentId" | "groupId", id: string) =>
    s.accounts.find((a) => a.account[key] === id)!;

  it("totals the period only", () => {
    expect(s.billedCents).toBe(3000 + 2625 + 3000);
    expect(s.receivedCents).toBe(5000);
  });

  it("counts only taught (done) lessons as hours and lessons", () => {
    expect(s.lessons).toBe(2);
    expect(s.minutes).toBe(105);
  });

  it("sums outstanding from positive all-time balances, ignoring credit", () => {
    // s1: 9000 billed − 3000 paid = 6000 owed; g1: 2625 − 3000 = −375 credit
    expect(acc("studentId", "s1").balanceCents).toBe(6000);
    expect(acc("groupId", "g1").balanceCents).toBe(-375);
    expect(s.outstandingCents).toBe(6000);
  });

  it("breaks down per account for the period", () => {
    expect(acc("studentId", "s1")).toMatchObject({
      billedCents: 6000,
      receivedCents: 2000,
      minutes: 60,
      lessons: 1,
    });
    expect(acc("groupId", "g1")).toMatchObject({
      billedCents: 2625,
      receivedCents: 3000,
      minutes: 45,
      lessons: 1,
    });
  });

  it("counts payday payments as received without creating an account", () => {
    const withPayday = summarize(lessons, charges, [
      ...payments,
      { student_id: null, group_id: null, date: "2026-03-15", amount_cents: 9000 },
    ], { from: "2026-03-01", to: "2026-03-31" });
    expect(withPayday.receivedCents).toBe(5000 + 9000);
    expect(withPayday.accounts).toHaveLength(2);
    expect(withPayday.outstandingCents).toBe(6000);
  });

  it("sums lesson_count (default 1) instead of counting rows, only for taught lessons", () => {
    const range = { from: "2026-03-01", to: "2026-03-31" };
    const rows = [
      { id: "a", date: "2026-03-02", duration_min: 80, status: "done" as const, lesson_count: 2 },
      { id: "b", date: "2026-03-03", duration_min: 60, status: "done" as const, lesson_count: null },
      { id: "c", date: "2026-03-04", duration_min: 120, status: "done" as const, lesson_count: 3 }, // group billing
      { id: "d", date: "2026-03-05", duration_min: 40, status: "no_show" as const, lesson_count: 2 }, // billed, not taught
      { id: "e", date: "2026-03-06", duration_min: 40, status: "cancelled" as const, lesson_count: 2 },
      { id: "f", date: "2026-04-02", duration_min: 40, status: "done" as const, lesson_count: 4 }, // outside range
    ];
    const ch: Record<string, Charge[]> = {
      a: [{ studentId: "s1", cents: 5000 }],
      b: [{ studentId: "s1", cents: 4000 }],
      c: [{ groupId: "g1", cents: 6000 }],
      d: [{ studentId: "s1", cents: 5000 }],
    };
    const r = summarize(rows, ch, [], range);
    expect(r.lessons).toBe(2 + 1 + 3);
    expect(r.accounts.find((a) => a.account.studentId === "s1")!.lessons).toBe(2 + 1);
    expect(r.accounts.find((a) => a.account.groupId === "g1")!.lessons).toBe(3);
  });
});
