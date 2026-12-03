import { type Charge, lessonCharges, summarize } from "../charges";

const base = {
  student_id: null,
  group_id: null,
  duration_min: 60,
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

describe("summarize", () => {
  const lessons = [
    { id: "l0", date: "2026-02-27", duration_min: 60, status: "done" as const },
    { id: "l1", date: "2026-03-02", duration_min: 60, status: "done" as const },
    { id: "l2", date: "2026-03-09", duration_min: 45, status: "done" as const },
    {
      id: "l3",
      date: "2026-03-10",
      duration_min: 60,
      status: "no_show" as const,
    },
    {
      id: "l4",
      date: "2026-03-11",
      duration_min: 60,
      status: "cancelled" as const,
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
});
