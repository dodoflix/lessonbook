/** Pure builders for CSV exports and the printable statement. No platform imports so they are testable. */
import type { Lesson } from "@/db/schema";
import { type Account, type Range, accountKey } from "@/domain/charges";
import { formatDuration, formatMoney } from "@/domain/money";
import { PAYDAY_AUTO } from "@/domain/payday";
import { formatDate, formatTime } from "@/domain/dates";
import { getLanguage, t } from "@/i18n";
import { type Ledger, accountInfo } from "./balance";

type Cell = string | number;

export const METHODS = ["cash", "transfer", "card", "other"] as const;
/** Stored method is free text; the four standard ones are shown translated. */
export const methodLabel = (m: string) =>
  m === "payday" || m === PAYDAY_AUTO ? t("money.payday.title") : (METHODS as readonly string[]).includes(m) ? t(`money.methods.${m}`) : m;

/** RFC 4180 quoting; text starting with = + - @ gets a leading apostrophe so spreadsheets don't run it as a formula. */
export function toCsv(rows: Cell[][]): string {
  const cell = (v: Cell) => {
    if (typeof v === "number") return String(v);
    const s = /^[=+\-@\t\r]/.test(v) ? `'${v}` : v;
    return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  return rows.map((r) => r.map(cell).join(",")).join("\r\n") + "\r\n";
}

const inRange = (date: string, r: Range) => date >= r.from && date <= r.to;
const money = (cents: number) => (cents / 100).toFixed(2);
const lessonName = (ledger: Ledger, l: Lesson) =>
  l.student_id
    ? (ledger.students.get(l.student_id)?.name ?? "")
    : (ledger.groups.get(l.group_id ?? "")?.name ?? "");
const payerName = (ledger: Ledger, p: Ledger["payments"][number]) =>
  p.student_id || p.group_id
    ? accountInfo(
        ledger,
        p.student_id ? { studentId: p.student_id } : { groupId: p.group_id! },
      ).name
    : t("money.payday.title");

export function lessonsCsv(ledger: Ledger, range: Range): string {
  const rows: Cell[][] = [
    [
      t("money.csv.date"),
      t("money.csv.time"),
      t("money.csv.who"),
      t("money.csv.topic"),
      t("money.csv.duration"),
      t("money.csv.lessons"),
      t("money.csv.rate"),
      t("money.csv.amount"),
      t("money.csv.status"),
    ],
  ];
  for (const l of ledger.lessons.filter((x) => inRange(x.date, range))) {
    const amount = ledger.charges[l.id].reduce((sum, c) => sum + c.cents, 0);
    const status = t(`money.status.${l.status}`);
    rows.push([
      l.date,
      l.start_time ?? "",
      lessonName(ledger, l),
      l.topic,
      l.duration_min,
      l.lesson_count ?? "",
      money(l.rate_cents),
      money(amount),
      l.billable || l.status === "cancelled"
        ? status
        : t("money.csv.notBilled", { status }),
    ]);
  }
  return toCsv(rows);
}

export function paymentsCsv(ledger: Ledger, range: Range): string {
  const rows: Cell[][] = [
    [
      t("money.csv.date"),
      t("money.csv.from"),
      t("money.csv.amount"),
      t("money.csv.method"),
      t("money.csv.note"),
    ],
  ];
  for (const p of [...ledger.payments]
    .reverse()
    .filter((x) => inRange(x.date, range)))
    rows.push([
      p.date,
      payerName(ledger, p),
      money(p.amount_cents),
      methodLabel(p.method),
      p.note,
    ]);
  return toCsv(rows);
}

const esc = (s: string) =>
  s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const day = formatDate;

/** Printable statement for one account: balance brought forward, lessons, payments, balance at the end of `range`. */
export function statementHtml(
  ledger: Ledger,
  account: Account,
  range: Range,
  ctx: { teacherName: string; currency: string },
): string {
  const key = accountKey(account);
  const fmt = (c: number) => esc(formatMoney(c, ctx.currency));
  const { name } = accountInfo(ledger, account);
  let before = 0;
  const lines: { date: string; text: string; cents: number }[] = [];
  const paid: { date: string; text: string; cents: number }[] = [];
  for (const l of ledger.lessons) {
    const cents = ledger.charges[l.id]
      .filter((c) => accountKey(c) === key)
      .reduce((s, c) => s + c.cents, 0);
    if (!ledger.charges[l.id].some((c) => accountKey(c) === key)) continue;
    if (l.date < range.from) before += cents;
    else if (l.date <= range.to) {
      const what = [
        l.group_id && account.studentId
          ? ledger.groups.get(l.group_id)?.name
          : "",
        l.topic,
      ]
        .filter(Boolean)
        .join(" · ");
      const time = l.start_time ? ` ${formatTime(l.start_time)}` : "";
      lines.push({
        date: l.date,
        text: `${esc(what || t("money.statement.lesson"))} <span class="m">${l.lesson_count === null ? formatDuration(l.duration_min) : t("money.lesson.n", { count: l.lesson_count })}${esc(time)}${l.status === "no_show" ? ` · ${esc(t("money.status.no_show"))}` : ""}</span>`,
        cents,
      });
    }
  }
  for (const p of ledger.payments) {
    if (
      (!p.student_id && !p.group_id) || // payday payments belong to no account
      accountKey(
        p.student_id ? { studentId: p.student_id } : { groupId: p.group_id! },
      ) !== key
    )
      continue;
    if (p.date < range.from) before -= p.amount_cents;
    else if (p.date <= range.to)
      paid.push({
        date: p.date,
        text: esc(
          `${t("money.statement.payment")}${p.method ? ` · ${methodLabel(p.method)}` : ""}${p.note ? ` · ${p.note}` : ""}`,
        ),
        cents: p.amount_cents,
      });
  }
  paid.reverse();
  const billed = lines.reduce((s, l) => s + l.cents, 0);
  const received = paid.reduce((s, l) => s + l.cents, 0);
  const row = (r: { date: string; text: string; cents: number }, sign = "") =>
    `<tr><td>${esc(day(r.date))}</td><td>${r.text}</td><td class="n">${sign}${fmt(r.cents)}</td></tr>`;
  const total = (label: string, cents: number, strong = false) =>
    `<tr class="${strong ? "strong" : ""}"><td colspan="2">${label}</td><td class="n">${fmt(cents)}</td></tr>`;
  return `<!doctype html><html lang="${getLanguage()}"><head><meta charset="utf-8"><title>${esc(t("money.statement.title", { name }))}</title><style>
  body{font:14px/1.5 system-ui,sans-serif;color:#222;margin:40px;max-width:720px}
  h1{font:600 24px Georgia,serif;margin:0 0 4px}h2{font:600 15px Georgia,serif;margin:28px 0 6px}
  p{margin:0;color:#666}table{width:100%;border-collapse:collapse}td{padding:6px 0;border-bottom:1px solid #e5e2dc;vertical-align:top}
  .n{text-align:right;font-variant-numeric:tabular-nums;white-space:nowrap}.m{color:#777}.strong td{font-weight:700;border-bottom:2px solid #222}
  </style></head><body>
  <h1>${esc(t("money.statement.title", { name }))}</h1>
  <p>${esc(day(range.from))} – ${esc(day(range.to))}${ctx.teacherName ? ` · ${esc(ctx.teacherName)}` : ""}</p>
  ${before ? `<h2>${esc(t("money.statement.broughtForward"))}</h2><table>${total(esc(t("money.statement.balanceBefore")), before)}</table>` : ""}
  <h2>${esc(t("money.statement.lessons"))}</h2><table>${lines.map((l) => row(l)).join("") || `<tr><td>${esc(t("money.statement.noLessons"))}</td></tr>`}${lines.length ? total(esc(t("money.statement.total")), billed) : ""}</table>
  ${paid.length ? `<h2>${esc(t("money.statement.payments"))}</h2><table>${paid.map((p) => row(p, "−")).join("")}${total(esc(t("money.statement.total")), received)}</table>` : ""}
  <h2>${esc(t("money.statement.balance"))}</h2><table>${total(esc(t(before + billed - received > 0 ? "money.statement.due" : "money.statement.balanceAt", { date: day(range.to) })), before + billed - received, true)}</table>
  </body></html>`;
}
