// Expected formatting, written independently of src/domain (Intl only) so a formatting bug there is caught here.
import { type Lang, TAGS } from './i18n';

const SYMBOLS: Record<string, string> = { TRY: '₺', USD: '$', EUR: '€', GBP: '£' };

/** Money as the app prints it: narrow symbol in both languages ("$45.50" en, "₺45,50" tr). */
export function money(cents: number, currency: string, lang: Lang): string {
  const out = new Intl.NumberFormat(TAGS[lang], { style: 'currency', currency, currencyDisplay: 'narrowSymbol' }).format(cents / 100);
  const sym = SYMBOLS[currency];
  return sym && out.includes(currency) ? out.replace(new RegExp(`${currency}[\\s\\u00a0]?`), sym) : out;
}

/** The numeric part only, for assertions that ignore the symbol. */
export const amount = (cents: number, lang: Lang) =>
  new Intl.NumberFormat(TAGS[lang], { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(cents / 100);

const local = (iso: string) => {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, m - 1, d);
};

export const date = (iso: string, lang: Lang) => local(iso).toLocaleDateString(TAGS[lang], { day: 'numeric', month: 'short', year: 'numeric' });
export const month = (iso: string, lang: Lang) => local(iso).toLocaleDateString(TAGS[lang], { month: 'long', year: 'numeric' });
export const weekday = (iso: string, lang: Lang, style: 'long' | 'short' = 'long') => local(iso).toLocaleDateString(TAGS[lang], { weekday: style });
export const time = (hhmm: string, lang: Lang) => {
  const [h, m] = hhmm.split(':').map(Number);
  return new Date(2000, 0, 1, h, m).toLocaleTimeString(TAGS[lang], { hour: lang === 'tr' ? '2-digit' : 'numeric', minute: '2-digit' }); // Turkish is a zero-padded 24-hour clock
};

export const addDays = (iso: string, n: number) => {
  const d = local(iso);
  d.setDate(d.getDate() + n);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

/** Escape for use inside a RegExp. */
export const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** Parse RFC 4180 CSV (quoted cells, doubled quotes, CRLF), dropping the BOM. */
export function parseCsv(text: string, delimiter = ','): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let quoted = false;
  const src = text.replace(/^\uFEFF/, '');
  for (let i = 0; i < src.length; i++) {
    const c = src[i];
    if (quoted) {
      if (c === '"' && src[i + 1] === '"') (cell += '"'), i++;
      else if (c === '"') quoted = false;
      else cell += c;
    } else if (c === '"') quoted = true;
    else if (c === delimiter) (row.push(cell), (cell = ''));
    else if (c === '\n' || c === '\r') {
      if (c === '\r' && src[i + 1] === '\n') i++;
      row.push(cell);
      rows.push(row);
      row = [];
      cell = '';
    } else cell += c;
  }
  if (cell || row.length) (row.push(cell), rows.push(row));
  return rows;
}
