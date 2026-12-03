import type { Range } from "@/domain/charges";
import {
  addDays,
  endOfMonth,
  fromISODate,
  isoWeekday,
  startOfMonth,
  startOfWeek,
  toISODate,
} from "@/domain/dates";
import type { useFormat } from "@/domain/format";
import { localeTag } from "@/i18n";

type Formatters = ReturnType<typeof useFormat>;

export type Period = "week" | "month" | "year";

export interface Bucket extends Range {
  label: string;
}

const monthStart = (y: number, m: number) => toISODate(new Date(y, m, 1));

/** The week (Mon–Sun), calendar month or calendar year containing `anchor`. */
export function rangeOf(period: Period, anchor: string): Range {
  if (period === "week") {
    const from = startOfWeek(anchor);
    return { from, to: addDays(from, 6) };
  }
  if (period === "month")
    return { from: startOfMonth(anchor), to: endOfMonth(anchor) };
  const y = anchor.slice(0, 4);
  return { from: `${y}-01-01`, to: `${y}-12-31` };
}

/** Anchor date one period earlier (-1) or later (+1). */
export function shift(period: Period, anchor: string, dir: -1 | 1): string {
  if (period === "week") return addDays(anchor, 7 * dir);
  const d = fromISODate(anchor);
  return period === "month"
    ? monthStart(d.getFullYear(), d.getMonth() + dir)
    : monthStart(d.getFullYear() + dir, 0);
}

/** "March 2026", "2026", or "2 Mar 2026 – 8 Mar 2026". `f` comes from useFormat() so labels follow the language. */
export function periodLabel(
  period: Period,
  anchor: string,
  f: Formatters,
): string {
  const { from, to } = rangeOf(period, anchor);
  if (period === "year") return from.slice(0, 4);
  return period === "month" ? f.month(from) : `${f.date(from)} – ${f.date(to)}`;
}

/** Bars for the chart: days in a week, weeks in a month, months in a year. */
export function buckets(period: Period, range: Range, f: Formatters): Bucket[] {
  const out: Bucket[] = [];
  if (period === "year") {
    const y = fromISODate(range.from).getFullYear();
    for (let m = 0; m < 12; m++) {
      const from = monthStart(y, m);
      out.push({
        from,
        to: endOfMonth(from),
        label: fromISODate(from).toLocaleDateString(localeTag(), {
          month: "narrow",
        }),
      });
    }
    return out;
  }
  const step = period === "week" ? 1 : 7;
  for (
    let s = period === "week" ? range.from : startOfWeek(range.from);
    s <= range.to;
    s = addDays(s, step)
  ) {
    const from = s < range.from ? range.from : s;
    const end = addDays(s, step - 1);
    const label =
      period === "week"
        ? f.weekday(isoWeekday(from), "short")
        : String(fromISODate(from).getDate());
    out.push({ from, to: end > range.to ? range.to : end, label });
  }
  return out;
}
