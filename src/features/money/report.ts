/** Pure builders for CSV text and the printable statement. No platform imports so they are testable. */
import { type Account, type Range, accountKey } from "@/domain/charges";
import { formatDuration, formatMoney } from "@/domain/money";
import { PAYDAY_AUTO } from "@/domain/payday";
import { formatDate, formatTime } from "@/domain/dates";
import { printDocument } from "@/ui/print/document";
import { getLanguage, t } from "@/i18n";
import { type Ledger, accountInfo } from "./balance";

type Cell = string | number;

export const METHODS = ["cash", "transfer", "card", "other"] as const;
/** Stored method is free text; the four standard ones are shown translated. */
export const methodLabel = (m: string) =>
  m === "payday" || m === PAYDAY_AUTO ? t("money.payday.title") : (METHODS as readonly string[]).includes(m) ? t(`money.methods.${m}`) : m;

/** RFC 4180 quoting with the chosen delimiter; text starting with = + - @ gets a leading apostrophe so spreadsheets don't run it as a formula (a plain number, even a negative one, is not text). */
export function toCsv(rows: Cell[][], delimiter = ","): string {
  const cell = (v: Cell) => {
    if (typeof v === "number") return String(v);
    const s = /^[=+\-@\t\r]/.test(v) && !/^-?\d+(?:[.,]\d+)?$/.test(v) ? `'${v}` : v;
    return s.includes(delimiter) || /["\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  return rows.map((r) => r.map(cell).join(delimiter)).join("\r\n") + "\r\n";
}

export const esc = (s: string) =>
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
    `<tr><td class="d">${esc(day(r.date))}</td><td>${r.text}</td><td class="n">${sign}${fmt(r.cents)}</td></tr>`;
  const balance = before + billed - received;
  const dueLabel = esc(t(balance > 0 ? "money.statement.due" : "money.statement.balanceAt", { date: day(range.to) }));
  const head = `<thead><tr><th>${esc(t("money.statement.date"))}</th><th>${esc(t("money.statement.description"))}</th><th class="n">${esc(t("money.statement.amount"))}</th></tr></thead>`;
  const sum = (label: string, value: string, cls = "") => `<tr class="${cls}"><td>${label}</td><td class="n">${value}</td></tr>`;
  const title = t("money.statement.title", { name });
  return printDocument({
    lang: getLanguage(),
    title: `${title} – ${day(range.from)} – ${day(range.to)}`,
    hue: "money",
    variant: "statement",
    body: `<header class="head"><div><h1>${esc(title)}</h1>
  <p class="meta">${esc(day(range.from))} – ${esc(day(range.to))}${ctx.teacherName ? ` · ${esc(ctx.teacherName)}` : ""}</p></div>
  <div class="key"><span>${dueLabel}</span><strong>${fmt(balance)}</strong></div></header>
  <section><h2>${esc(t("money.statement.lessons"))}</h2><table>${head}<tbody>${lines.map((l) => row(l)).join("") || `<tr><td colspan="3" class="empty">${esc(t("money.statement.noLessons"))}</td></tr>`}</tbody></table></section>
  ${paid.length ? `<section><h2>${esc(t("money.statement.payments"))}</h2><table>${head}<tbody>${paid.map((p) => row(p, "−")).join("")}</tbody></table></section>` : ""}
  <section class="sum"><table>${before ? sum(esc(t("money.statement.balanceBefore")), fmt(before)) : ""}${sum(esc(t("money.statement.lessons")), fmt(billed))}${paid.length ? sum(esc(t("money.statement.payments")), `−${fmt(received)}`) : ""}${sum(dueLabel, fmt(balance), "final")}</table></section>`,
  });
}
