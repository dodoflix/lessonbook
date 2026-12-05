/** An Excel workbook (Office Open XML) written by hand: one worksheet per table, a bold frozen header row, real numbers, dates and currency. */
import type { Column, Table, Value } from './tables';
import { zip } from './zip';

const utf8 = new TextEncoder();
const XML = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';
const NS = 'xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"';
const REL = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';

// Characters XML 1.0 cannot carry at all (stray control codes in a note) are dropped rather than corrupting the file.
const esc = (s: string) =>
  s
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]/g, '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');

/** Cell styles (index into cellXfs in styles.xml). */
const STYLE = { header: 1, date: 2, money: 3, int: 4 } as const;

/** Column letters: 0 → A, 26 → AA. */
const letters = (i: number): string => (i < 26 ? '' : letters(Math.floor(i / 26) - 1)) + String.fromCharCode(65 + (i % 26));

/** Days since 1899-12-30, the epoch Excel counts dates from. */
const serial = (iso: string) => {
  const [y, m, d] = iso.split('-').map(Number);
  return Date.UTC(y, m - 1, d) / 86_400_000 + 25_569;
};

const sheetName = (name: string, taken: string[]) => {
  const base = name.replace(/[\][:*?/\\\s]+/g, ' ').trim().slice(0, 28) || 'Sheet';
  let n = base;
  for (let i = 2; taken.some((x) => x.toLowerCase() === n.toLowerCase()); i++) n = `${base} ${i}`;
  return n;
};

function cell(c: Column, v: Value, ref: string): string {
  if (v === null || v === '') return '';
  if (c.type === 'text') return `<c r="${ref}" t="inlineStr"><is><t xml:space="preserve">${esc(String(v))}</t></is></c>`;
  if (c.type === 'date') return `<c r="${ref}" s="${STYLE.date}"><v>${serial(String(v))}</v></c>`;
  return `<c r="${ref}" s="${STYLE[c.type]}"><v>${c.type === 'money' ? Number(v) / 100 : v}</v></c>`; // cents → units; cents/100 prints as its shortest decimal
}

function sheetXml(table: Table): string {
  const { columns, rows } = table;
  const widths = columns.map((c, i) => {
    const longest = Math.max(c.header.length, ...rows.map((r) => (c.type === 'date' ? 10 : c.type === 'money' ? 12 : String(r[i] ?? '').length)));
    return Math.min(60, Math.max(8, longest + 2));
  });
  const head = columns.map((c, i) => `<c r="${letters(i)}1" s="${STYLE.header}" t="inlineStr"><is><t xml:space="preserve">${esc(c.header)}</t></is></c>`).join('');
  const body = rows.map((r, n) => `<row r="${n + 2}">${columns.map((c, i) => cell(c, r[i], `${letters(i)}${n + 2}`)).join('')}</row>`).join('');
  return `${XML}<worksheet ${NS}><sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><sheetFormatPr defaultRowHeight="15"/><cols>${widths.map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>`).join('')}</cols><sheetData><row r="1">${head}</row>${body}</sheetData></worksheet>`;
}

/** `symbol` is the currency sign shown before every amount. */
function stylesXml(symbol: string): string {
  const sign = symbol.replace(/"/g, '');
  const money = esc(`"${sign}"#,##0.00;-"${sign}"#,##0.00`);
  return `${XML}<styleSheet ${NS}><numFmts count="1"><numFmt numFmtId="164" formatCode="${money}"/></numFmts><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts><fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills><borders count="2"><border><left/><right/><top/><bottom/><diagonal/></border><border><left/><right/><top/><bottom style="thin"><color auto="1"/></bottom><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="5"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="0" borderId="1" xfId="0" applyFont="1" applyBorder="1"/><xf numFmtId="14" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/><xf numFmtId="164" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/><xf numFmtId="1" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`;
}

/** The workbook as .xlsx bytes. `currency` is an ISO code ("TRY"): amounts are cells with that currency's sign. */
export function xlsx(tables: Table[], currency: string): Uint8Array<ArrayBuffer> {
  const names: string[] = [];
  for (const tb of tables) names.push(sheetName(tb.name, names));
  const symbol = (() => {
    try {
      return new Intl.NumberFormat('en', { style: 'currency', currency, currencyDisplay: 'narrowSymbol' }).formatToParts(0).find((p) => p.type === 'currency')?.value ?? currency;
    } catch {
      return currency;
    }
  })();
  const files: [string, string][] = [
    ['[Content_Types].xml', `${XML}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>${tables.map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join('')}</Types>`],
    ['_rels/.rels', `${XML}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="${REL}/officeDocument" Target="xl/workbook.xml"/></Relationships>`],
    ['xl/workbook.xml', `${XML}<workbook ${NS} xmlns:r="${REL}"><sheets>${names.map((n, i) => `<sheet name="${esc(n)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join('')}</sheets></workbook>`],
    ['xl/_rels/workbook.xml.rels', `${XML}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${tables.map((_, i) => `<Relationship Id="rId${i + 1}" Type="${REL}/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join('')}<Relationship Id="rId${tables.length + 1}" Type="${REL}/styles" Target="styles.xml"/></Relationships>`],
    ['xl/styles.xml', stylesXml(symbol)],
    ...tables.map((tb, i): [string, string] => [`xl/worksheets/sheet${i + 1}.xml`, sheetXml(tb)]),
  ];
  return zip(files.map(([name, text]) => ({ name, data: utf8.encode(text) })));
}
