/** Renders an `Export` as a file: Excel, CSV (a .zip of CSVs for several datasets), JSON, or a printable page. No platform imports. */
import type { Range } from '@/domain/charges';
import { formatDate } from '@/domain/dates';
import { formatDuration, formatMoney } from '@/domain/money';
import { getLanguage, t } from '@/i18n';
import { printDocument } from '@/ui/print/document';
import { esc, toCsv } from '../report';
import type { Column, Export, Table, Value, What } from './tables';
import { xlsx } from './xlsx';
import { zip } from './zip';

export type Format = 'xlsx' | 'csv' | 'pdf' | 'json';
export type Delimiter = ',' | ';';
export const DELIMITERS: Delimiter[] = [',', ';'];

/** What a Turkish (or any decimal-comma) spreadsheet expects: `;` between cells, so `,` can mark the decimals. Others use `,`. */
export const defaultDelimiter = (lang: string): Delimiter => (lang === 'tr' ? ';' : ',');

const utf8 = new TextEncoder();

/** Exact cents → "12.50" (or "12,50"), no floating point. */
const decimal = (cents: number, comma: boolean) => {
  const s = `${cents < 0 ? '-' : ''}${Math.trunc(Math.abs(cents) / 100)}.${String(Math.abs(cents) % 100).padStart(2, '0')}`;
  return comma ? s.replace('.', ',') : s;
};

/** Plain numbers with a dot, no currency sign, so a spreadsheet parses them; the `;` flavour uses a decimal comma for decimal-comma locales. */
export function csvText(table: Table, delimiter: Delimiter): string {
  const comma = delimiter === ';';
  const cell = (c: Column, v: Value) => (v === null ? '' : c.type === 'money' ? decimal(Number(v), comma) : typeof v === 'number' ? String(v) : v);
  return toCsv([table.columns.map((c) => c.header), ...table.rows.map((r) => r.map((v, i) => cell(table.columns[i], v)))], delimiter);
}

const slug = (s: string) => s.normalize('NFKD').replace(/\p{M}/gu, '').replace(/ı/g, 'i').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

/** `lessonbook-<dataset>[-<student or group>]-<from>_<to>`, the file name without extension. */
export const fileStem = (what: What, range: Range, who?: string) => ['lessonbook', t(`money.export.file.${what}`), who && slug(who), `${range.from}_${range.to}`].filter(Boolean).join('-');

export interface Context {
  currency: string;
  delimiter: Delimiter;
  period: Range;
  owner?: { kind: 'student' | 'group'; id: string; name: string };
  /** ISO timestamp written into the JSON. */
  exportedAt: string;
  /** `fileStem(...)`. */
  stem: string;
}

/** The machine-readable form: arrays of objects, ISO dates, amounts in cents plus as formatted text. */
export function jsonText(exp: Export, ctx: Context): string {
  const rows = (tb: Table) =>
    tb.rows.map((r) =>
      Object.fromEntries(
        tb.columns.flatMap((c, i) => {
          const v = r[i];
          return c.type === 'money' && v !== null ? [[`${c.key}Cents`, v], [`${c.key}Formatted`, formatMoney(Number(v), ctx.currency)]] : [[c.key, v]];
        }),
      ),
    );
  return JSON.stringify({ app: 'lessonbook', exportedAt: ctx.exportedAt, currency: ctx.currency, period: ctx.period, owner: ctx.owner ?? null, totals: exp.figures, ...Object.fromEntries(exp.tables.map((tb) => [tb.key, rows(tb)])) }, null, 2) + '\n';
}

const MIME = { xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', csv: 'text/csv;charset=utf-8', zip: 'application/zip', json: 'application/json' };

/** The download for a non-print format: its bytes, MIME type and file extension. CSV is UTF-8 with a BOM so spreadsheets read it right. */
export function renderFile(exp: Export, format: Exclude<Format, 'pdf'>, ctx: Context): { blob: Blob; name: string } {
  if (format === 'xlsx') return { blob: new Blob([xlsx(exp.tables, ctx.currency)], { type: MIME.xlsx }), name: `${ctx.stem}.xlsx` };
  if (format === 'json') return { blob: new Blob([jsonText(exp, ctx)], { type: MIME.json }), name: `${ctx.stem}.json` };
  const csv = (tb: Table) => utf8.encode(`\uFEFF${csvText(tb, ctx.delimiter)}`);
  if (exp.tables.length === 1) return { blob: new Blob([csv(exp.tables[0])], { type: MIME.csv }), name: `${ctx.stem}.csv` };
  return { blob: new Blob([zip(exp.tables.map((tb) => ({ name: `${t(`money.export.file.${tb.key}`)}.csv`, data: csv(tb) })))], { type: MIME.zip }), name: `${ctx.stem}.zip` };
}

/** The printable report: the screen's figures, then each dataset as a table with a total row. */
export function exportHtml(exp: Export, ctx: { currency: string; teacherName: string; period: string; who?: string }): string {
  const { figures: f } = exp;
  const money = (c: number) => esc(formatMoney(c, ctx.currency));
  const show = (c: Column, v: Value) => (v === null ? '' : c.type === 'money' ? money(Number(v)) : c.type === 'date' ? esc(formatDate(String(v))) : esc(String(v)));
  const cls = (c: Column) => (c.type === 'text' ? '' : c.type === 'date' ? ' class="d"' : ' class="n"');
  const sum = (label: string, value: string) => `<tr><td>${esc(label)}</td><td class="n">${value}</td></tr>`;
  const title = t('money.export.docTitle');
  const table = (tb: Table) => {
    const totals = tb.columns.map((c, i) => (c.sum ? tb.rows.reduce((s, r) => s + Number(r[i] ?? 0), 0) : null));
    const total = totals.some((x) => x !== null) && tb.rows.length;
    const cells = (c: Column, i: number) => (i === 0 ? esc(t('money.export.total')) : totals[i] === null ? '' : c.type === 'money' ? money(totals[i]!) : String(totals[i]));
    return `<section><h2>${esc(tb.name)}</h2><table class="data"><thead><tr>${tb.columns.map((c) => `<th${c.type === 'text' || c.type === 'date' ? '' : ' class="n"'}>${esc(c.header)}</th>`).join('')}</tr></thead><tbody>${
      tb.rows.map((r) => `<tr>${tb.columns.map((c, i) => `<td${cls(c)}>${show(c, r[i])}</td>`).join('')}</tr>`).join('') || `<tr><td colspan="${tb.columns.length}" class="empty">${esc(t('money.export.empty'))}</td></tr>`
    }${total ? `<tr class="total">${tb.columns.map((c, i) => `<td${cls(c)}>${cells(c, i)}</td>`).join('')}</tr>` : ''}</tbody></table></section>`;
  };
  return printDocument({
    lang: getLanguage(),
    title: `${title} – ${ctx.period}`,
    hue: 'money',
    variant: 'export',
    body: `<header class="head"><div><h1>${esc(title)}</h1><p class="meta">${esc([ctx.period, ctx.who, ctx.teacherName].filter(Boolean).join(' · '))}</p></div>
  <div class="key"><span>${esc(t('money.summary.earned'))}</span><strong>${money(f.billedCents)}</strong></div></header>
  <section class="sum"><table>${sum(t('money.summary.received'), money(f.receivedCents))}${sum(t('money.summary.hours'), esc(formatDuration(f.minutes)))}${sum(t('money.csv.lessons'), String(f.lessons))}${f.balanceCents === null ? '' : sum(t('money.summary.outstanding'), money(f.balanceCents))}</table></section>
  ${exp.tables.map(table).join('')}`,
  });
}
