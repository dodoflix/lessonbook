import { earnedIn } from "../charges";
import { duePaydays, nextPeriod, openPeriod, PAYDAY_AUTO, payPeriods, resolvePaydays, startingSince } from "../payday";

describe("payPeriods", () => {
  it("is (previous payday, payday] for each payday in the range", () => {
    expect(payPeriods(15, "2026-01-01", "2026-03-31")).toEqual([
      { from: "2025-12-16", to: "2026-01-15" },
      { from: "2026-01-16", to: "2026-02-15" },
      { from: "2026-02-16", to: "2026-03-15" },
    ]);
  });

  it("includes both ends of the range", () => {
    expect(payPeriods(15, "2026-01-15", "2026-02-15").map((p) => p.to)).toEqual(["2026-01-15", "2026-02-15"]);
    expect(payPeriods(15, "2026-01-16", "2026-02-14")).toEqual([]);
  });

  it("clamps day 31 and short months to the last day", () => {
    expect(payPeriods(31, "2026-01-01", "2026-04-30")).toEqual([
      { from: "2026-01-01", to: "2026-01-31" },
      { from: "2026-02-01", to: "2026-02-28" },
      { from: "2026-03-01", to: "2026-03-31" },
      { from: "2026-04-01", to: "2026-04-30" },
    ]);
    expect(payPeriods(30, "2026-02-01", "2026-02-28").map((p) => p.to)).toEqual(["2026-02-28"]);
  });

  it("knows leap years", () => {
    expect(payPeriods(31, "2028-02-01", "2028-03-01")).toEqual([{ from: "2028-02-01", to: "2028-02-29" }]);
    expect(payPeriods(29, "2027-02-01", "2027-02-28")).toEqual([{ from: "2027-01-30", to: "2027-02-28" }]);
    expect(payPeriods(29, "2028-02-01", "2028-02-29")).toEqual([{ from: "2028-01-30", to: "2028-02-29" }]);
  });

  it("crosses year ends", () => {
    expect(payPeriods(1, "2025-12-20", "2026-01-05")).toEqual([{ from: "2025-12-02", to: "2026-01-01" }]);
  });
});

describe("nextPeriod / openPeriod / startingSince", () => {
  it("next payday is strictly after today", () => {
    expect(nextPeriod(15, "2026-01-14").to).toBe("2026-01-15");
    expect(nextPeriod(15, "2026-01-15")).toEqual({ from: "2026-01-16", to: "2026-02-15" });
  });

  it("starts the open period after the latest recorded payday", () => {
    expect(openPeriod(15, "2026-02-01", ["2026-01-15"])).toEqual({ from: "2026-01-16", to: "2026-02-15" });
    expect(openPeriod(20, "2026-02-01", ["2026-01-25"])).toEqual({ from: "2026-01-26", to: "2026-02-20" });
  });

  it("begins with exactly the latest completed period", () => {
    expect(startingSince(15, "2026-03-01")).toBe("2026-01-15");
    expect(startingSince(15, "2026-03-15")).toBe("2026-02-15");
    expect(duePaydays(15, startingSince(15, "2026-03-01"), "2026-03-01", [], [], () => 100).map((p) => p.date)).toEqual(["2026-02-15"]);
  });
});

describe("duePaydays", () => {
  const earned = (r: { from: string; to: string }) => (r.to === "2026-02-15" ? 5000 : r.to === "2026-03-15" ? 700 : 0);

  it("records each unrecorded payday since 'since' with its period's earnings", () => {
    expect(duePaydays(15, "2026-01-15", "2026-03-20", [], [], earned)).toEqual([
      { date: "2026-02-15", cents: 5000 },
      { date: "2026-03-15", cents: 700 },
    ]);
  });

  it("skips paydays already recorded, so repeated runs add nothing", () => {
    const d = ["2026-02-15", "2026-03-15"];
    expect(duePaydays(15, "2026-01-15", "2026-03-20", d, d, earned)).toEqual([]);
  });

  it("never records an undone payday again", () => {
    expect(duePaydays(15, "2026-01-15", "2026-03-20", ["2026-02-15"], [], earned).map((p) => p.date)).toEqual(["2026-03-15"]);
  });

  it("ignores paydays that have not come yet or are before 'since'", () => {
    expect(duePaydays(15, "2026-02-15", "2026-03-14", [], [], earned)).toEqual([]);
  });

  it("skips empty periods", () => {
    expect(duePaydays(15, "2026-03-15", "2026-04-20", [], [], earned)).toEqual([]);
  });

  it("settles at most a year of missed paydays", () => {
    expect(duePaydays(15, "2020-01-01", "2026-03-20", [], [], () => 1)).toHaveLength(12);
  });

  it("starts a period after the latest recorded payday when the day changed", () => {
    const seen: { from: string; to: string }[] = [];
    duePaydays(10, "2026-01-01", "2026-03-12", ["2026-02-15"], ["2026-02-15"], (r) => (seen.push(r), 1));
    expect(seen).toEqual([{ from: "2026-02-16", to: "2026-03-10" }]);
  });

  it("treats a period before a recorded payday as covered", () => {
    expect(duePaydays(15, "2026-01-01", "2026-03-20", [], ["2026-03-01"], earned).map((p) => p.date)).toEqual(["2026-03-15"]);
  });
});

describe("resolvePaydays", () => {
  const row = (date: string, method = PAYDAY_AUTO, amount_cents = 0) => ({ id: `payday:${date}`, date, method, amount_cents });
  const lessons = [
    { id: "a", date: "2026-02-10" },
    { id: "b", date: "2026-02-20" },
    { id: "c", date: "2026-03-10" },
    { id: "late", date: "2026-02-12" }, // logged (or synced) after the payday was recorded
  ];
  const charges = { a: [{ studentId: "s", cents: 1000 }], b: [{ studentId: "s", cents: 2000 }], c: [{ studentId: "s", cents: 400 }], late: [{ studentId: "s", cents: 50 }] };
  const earned = (r: { from: string; to: string }) => earnedIn(lessons, charges, r);

  it("derives an auto payday from its period's charges, late lessons included", () => {
    const [p] = resolvePaydays([row("2026-02-15")], 15, earned);
    expect(p.amount_cents).toBe(1000 + 50); // (Jan 15, Feb 15]; Feb 20 belongs to the next period
  });

  it("derives each period separately", () => {
    const out = resolvePaydays([row("2026-03-15"), row("2026-02-15")], 15, earned);
    expect(out.map((p) => p.amount_cents)).toEqual([2000 + 400, 1050]);
  });

  it("leaves confirmed (fixed) paydays and normal payments alone", () => {
    const fixed = row("2026-02-15", "payday", 777);
    const cash = { id: "x", date: "2026-02-15", method: "cash", amount_cents: 5 };
    expect(resolvePaydays([fixed, cash], 15, earned)).toEqual([fixed, cash]);
  });

  it("starts after an earlier payday row when the schedule changed, never double counting", () => {
    const out = resolvePaydays([row("2026-02-15", "payday", 1), row("2026-03-10")], 10, earned);
    expect(out[1].amount_cents).toBe(2000 + 400); // Feb 16 .. Mar 10
  });
});

describe("changing the payday day", () => {
  const earned = () => 1000;
  it("drops the old schedule's auto payday: switching 1 → 15 records no payday on the 1st and the open period is Nov 16 – Dec 15", () => {
    const now = "2026-12-04";
    const onFirst = duePaydays(1, startingSince(1, now), now, [], [], earned);
    expect(onFirst.map((p) => p.date)).toEqual(["2026-12-01"]);

    // setPayday tombstones the unconfirmed Dec 1 row as a reset (not an undo) and recomputes `since`,
    // so the new schedule settles as if the 1st never existed.
    const on15th = duePaydays(15, startingSince(15, now), now, [], [], earned);
    expect(on15th.map((p) => p.date)).toEqual(["2026-11-15"]);
    expect(openPeriod(15, now, on15th.map((p) => p.date))).toEqual({ from: "2026-11-16", to: "2026-12-15" });
  });
});
