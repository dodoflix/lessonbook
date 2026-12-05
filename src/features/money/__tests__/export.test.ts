// @vitest-environment jsdom
import type { Lesson, Payment, Student } from '@/db/schema';
import { buildLedger } from '../balance';
import { csvText, defaultDelimiter, exportHtml, fileStem, jsonText, renderFile } from '../export/files';
import { buildExport, dataBounds, type Table } from '../export/tables';
import { xlsx } from '../export/xlsx';
import { crc32, zip } from '../export/zip';
import { readXlsx, unzip } from './unzip';

const base = { updated_at: '', deleted: 0 as const };
const student = (id: string, name: string): Student => ({ ...base, id, name, subject: '', color: 0, rate_cents: null, guardian_name: '', guardian_contact: '', contact: '', notes: '', archived: 0, created_at: '', avatar: null });
const lesson = (o: Partial<Lesson> & Pick<Lesson, 'id' | 'date'>): Lesson => ({ ...base, start_time: '16:00', duration_min: 60, student_id: 's1', group_id: null, topic: '', notes: '', homework: '', homework_status: null, status: 'done', billable: 1, rate_cents: 5000, created_at: '', event_key: null, lesson_count: null, billing: null, ...o });
const payment = (o: Partial<Payment> & Pick<Payment, 'id' | 'date' | 'amount_cents'>): Payment => ({ ...base, student_id: 's1', group_id: null, method: 'cash', note: '', ...o });

const students = [student('s1', 'Ece Şahin'), student('s2', 'Çağlar Öğüt')];
const lessons = [
  lesson({ id: 'l1', date: '2026-12-01', topic: 'İntegral; türev & "limit"' }),
  lesson({ id: 'l2', date: '2026-12-04', student_id: 's2', duration_min: 90, topic: '=1+1', start_time: null }),
  lesson({ id: 'l3', date: '2026-12-05', student_id: 's2', lesson_count: 2, rate_cents: 2505, topic: 'ctl\u0001char' }),
  lesson({ id: 'l4', date: '2026-12-06', status: 'cancelled', billable: 0 }),
  lesson({ id: 'l5', date: '2026-11-10', topic: 'old' }),
];
// Newest first, as the database lists them.
const payments = [
  payment({ id: 'payday:2026-12-15', date: '2026-12-15', amount_cents: 777, student_id: null, method: 'payday' }),
  payment({ id: 'p2', date: '2026-12-04', amount_cents: 1005, student_id: 's2', note: 'a, "b"\nc' }),
  payment({ id: 'p1', date: '2026-12-02', amount_cents: 2000 }),
];
const ledger = buildLedger(lessons, [], [], payments, students, [], 1);
const december = { from: '2026-12-01', to: '2026-12-31' };
const all = (o: Partial<Parameters<typeof buildExport>[1]> = {}) => buildExport(ledger, { what: 'all', range: december, balances: true, ...o });
const ctx = { currency: 'USD', delimiter: ',' as const, period: december, exportedAt: '2026-12-04T10:00:00.000Z', stem: 'lessonbook-test' };
const bytes = (b: Blob) =>
  new Promise<Uint8Array>((done) => {
    const r = new FileReader();
    r.onload = () => done(new Uint8Array(r.result as ArrayBuffer));
    r.readAsArrayBuffer(b);
  });

describe('zip', () => {
  it('crc32 matches the standard check value', () => {
    expect(crc32(new TextEncoder().encode('123456789'))).toBe(0xcbf43926);
    expect(crc32(new Uint8Array())).toBe(0);
  });

  it('round-trips entries, including UTF-8 names, empty files and binary data', () => {
    const bin = Uint8Array.from({ length: 300 }, (_, i) => i % 256);
    const files = unzip(zip([{ name: 'özet.csv', data: new TextEncoder().encode('Ş') }, { name: 'empty', data: new Uint8Array() }, { name: 'dir/bin', data: bin }], new Date(2026, 11, 4, 10, 30, 8)));
    expect([...files.keys()]).toEqual(['özet.csv', 'empty', 'dir/bin']);
    expect(new TextDecoder().decode(files.get('özet.csv'))).toBe('Ş');
    expect(files.get('empty')).toHaveLength(0);
    expect([...files.get('dir/bin')!]).toEqual([...bin]);
  });

  it('stamps entries with the DOS date and time', () => {
    const out = zip([{ name: 'a', data: new Uint8Array([1]) }], new Date(2026, 11, 4, 10, 30, 8));
    const v = new DataView(out.buffer);
    expect(v.getUint16(10, true)).toBe((10 << 11) | (30 << 5) | 4);
    expect(v.getUint16(12, true)).toBe(((2026 - 1980) << 9) | (12 << 5) | 4);
  });
});

describe('Excel workbook', () => {
  const book = xlsx(all().tables, 'USD');
  const parts = unzip(book);
  const sheets = readXlsx(book);
  const lessonsSheet = sheets[0].rows;

  it('is a package whose every part is well-formed XML and is declared in the content types', () => {
    const types = new TextDecoder().decode(parts.get('[Content_Types].xml'));
    for (const [name, data] of parts) {
      const doc = new DOMParser().parseFromString(new TextDecoder().decode(data), 'application/xml');
      expect(doc.getElementsByTagName('parsererror'), name).toHaveLength(0);
      if (name.startsWith('xl/worksheets/')) expect(types).toContain(`PartName="/${name}"`);
    }
    expect([...parts.keys()].sort()).toEqual(['[Content_Types].xml', '_rels/.rels', 'xl/_rels/workbook.xml.rels', 'xl/styles.xml', 'xl/workbook.xml', 'xl/worksheets/sheet1.xml', 'xl/worksheets/sheet2.xml', 'xl/worksheets/sheet3.xml']);
  });

  it('has one sheet per dataset, a bold frozen header row and sized columns', () => {
    expect(sheets.map((s) => s.name)).toEqual(['Lessons', 'Payments', 'Summary']);
    expect(lessonsSheet[0]).toEqual(['Date', 'Time', 'Student/Group', 'Topic', 'Duration (min)', 'Lessons', 'Rate (per hour or lesson)', 'Amount', 'Status']);
    const xml = new TextDecoder().decode(parts.get('xl/worksheets/sheet1.xml'));
    expect(xml).toContain('<pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/>');
    expect(xml).toMatch(/<c r="A1" s="1" t="inlineStr">/); // style 1 = the bold header
    expect(xml).toMatch(/<col min="3" max="3" width="\d+" customWidth="1"\/>/);
    expect(new TextDecoder().decode(parts.get('xl/styles.xml'))).toMatch(/<font><b\/>/);
  });

  it('stores amounts as numbers in units, dates as real dates, and text as text', () => {
    const [, first, second, third] = lessonsSheet;
    expect(first.slice(0, 3)).toEqual([46357, '16:00', 'Ece Şahin']); // 2026-12-01 as an Excel serial
    expect(second[0]).toBe(46360); // 2026-12-04
    expect(second[1]).toBeNull(); // no start time: an empty cell, not ""
    expect(first.slice(4, 8)).toEqual([60, null, 50, 50]);
    expect(second.slice(4, 8)).toEqual([90, null, 50, 75]);
    expect(third.slice(4, 8)).toEqual([60, 2, 25.05, 50.1]); // 2 × 25.05, cents/100 prints exactly
    const xml = new TextDecoder().decode(parts.get('xl/worksheets/sheet1.xml'));
    expect(xml).toContain('<c r="H2" s="3"><v>50</v></c>'); // style 3 = currency
    expect(xml).toContain('<c r="A2" s="2"><v>46357</v></c>'); // style 2 = date
    const styles = new TextDecoder().decode(parts.get('xl/styles.xml'));
    expect(styles).toContain('formatCode="&quot;$&quot;#,##0.00;-&quot;$&quot;#,##0.00"');
    expect(styles).toContain('numFmtId="14"');
  });

  it('keeps Turkish letters, escapes markup, never turns text into a formula and drops illegal control characters', () => {
    const topics = lessonsSheet.map((r) => r[3]);
    expect(topics).toContain('İntegral; türev & "limit"');
    expect(topics).toContain('=1+1'); // a string cell, not a formula
    expect(topics).toContain('ctlchar');
    expect(lessonsSheet.map((r) => r[2])).toContain('Çağlar Öğüt');
    const xml = new TextDecoder().decode(parts.get('xl/worksheets/sheet1.xml'));
    expect(xml).not.toContain('<f>');
    expect(xml).toContain('İntegral; türev &amp; &quot;limit&quot;');
    expect(xml).not.toContain('\u0001');
  });

  it('writes payments with their note intact and sums like the data', () => {
    const rows = sheets[1].rows;
    expect(rows[0]).toEqual(['Date', 'From', 'Amount', 'Method', 'Note']);
    expect(rows.slice(1).map((r) => [r[1], r[2], r[4]])).toEqual([['Ece Şahin', 20, null], ['Çağlar Öğüt', 10.05, 'a, "b"\nc'], ['Payday', 7.77, null]]);
  });

  it('gives sheets valid unique names and letters columns past Z', () => {
    const wide: Table = { key: 'lessons', name: 'A/B:C?*[x]', columns: Array.from({ length: 28 }, (_, i) => ({ key: `c${i}`, header: `h${i}`, type: 'int' as const })), rows: [Array.from({ length: 28 }, (_, i) => i)] };
    const book2 = xlsx([wide, { ...wide, name: 'a/b:c?*[x]' }, { ...wide, name: '' }], 'EUR');
    const out = readXlsx(book2);
    expect(out.map((s) => s.name)).toEqual(['A B C x', 'a b c x 2', 'Sheet']);
    expect(out[0].rows[1].at(-1)).toBe(27);
    expect(new TextDecoder().decode(unzip(book2).get('xl/worksheets/sheet1.xml'))).toContain('<c r="AB2"');
    expect(new TextDecoder().decode(unzip(book2).get('xl/styles.xml'))).toContain('€');
  });
});

describe('CSV', () => {
  const lessonsTable = all().tables[0];
  const rows = (text: string) => text.trimEnd().split('\r\n');

  it('comma: dot decimals, quoting only where needed, formulas defused', () => {
    const lines = rows(csvText(lessonsTable, ','));
    expect(lines[0]).toBe('Date,Time,Student/Group,Topic,Duration (min),Lessons,Rate (per hour or lesson),Amount,Status');
    expect(lines[1]).toBe('2026-12-01,16:00,Ece Şahin,"İntegral; türev & ""limit""",60,,50.00,50.00,Done');
    expect(lines[2]).toBe("2026-12-04,,Çağlar Öğüt,'=1+1,90,,50.00,75.00,Done");
    expect(lines[3]).toContain(',2,25.05,50.10,');
  });

  it('semicolon: decimal comma for a Turkish spreadsheet, and a ; inside a cell is quoted', () => {
    const lines = rows(csvText(lessonsTable, ';'));
    expect(lines[0].split(';')).toHaveLength(9);
    expect(lines[1]).toBe('2026-12-01;16:00;Ece Şahin;"İntegral; türev & ""limit""";60;;50,00;50,00;Done');
    expect(lines[3]).toContain(';2;25,05;50,10;');
    expect(defaultDelimiter('tr')).toBe(';');
    expect(defaultDelimiter('en')).toBe(',');
  });

  it('writes negative amounts as numbers, never as text with an apostrophe', () => {
    const credit: Table = { key: 'payments', name: 'p', columns: [{ key: 'amount', header: 'Amount', type: 'money' }], rows: [[-1250], [5]] };
    expect(csvText(credit, ';')).toBe('Amount\r\n-12,50\r\n0,05\r\n');
    expect(csvText(credit, ',')).toBe('Amount\r\n-12.50\r\n0.05\r\n');
  });
});

describe('files', () => {
  it('one dataset is a BOM-prefixed .csv; several are a .zip of CSVs named after the datasets', async () => {
    const one = renderFile(all({ what: 'payments' }), 'csv', { ...ctx, delimiter: ';' });
    expect(one.name).toBe('lessonbook-test.csv');
    expect(new TextDecoder('utf-8', { ignoreBOM: true }).decode(await bytes(one.blob)).startsWith('\uFEFFDate;From;Amount;')).toBe(true);
    const bundle = renderFile(all(), 'csv', ctx);
    expect(bundle.name).toBe('lessonbook-test.zip');
    const files = unzip(await bytes(bundle.blob));
    expect([...files.keys()]).toEqual(['lessons.csv', 'payments.csv', 'summary.csv']);
    expect(new TextDecoder().decode(files.get('payments.csv'))).toContain('2026-12-02,Ece Şahin,20.00,Cash,');
  });

  it('Excel file bytes are the workbook', async () => {
    const f = renderFile(all(), 'xlsx', ctx);
    expect(f.name).toBe('lessonbook-test.xlsx');
    expect(f.blob.type).toContain('spreadsheetml.sheet');
    expect(readXlsx(await bytes(f.blob)).map((s) => s.name)).toEqual(['Lessons', 'Payments', 'Summary']);
  });

  it('JSON has ISO dates, cents and formatted amounts, and the totals', async () => {
    const json = JSON.parse(new TextDecoder().decode(await bytes(renderFile(all(), 'json', { ...ctx, owner: undefined }).blob)));
    expect(json).toMatchObject({ app: 'lessonbook', currency: 'USD', period: december, owner: null, exportedAt: ctx.exportedAt });
    expect(json.lessons[0]).toEqual({ date: '2026-12-01', time: '16:00', who: 'Ece Şahin', topic: 'İntegral; türev & "limit"', duration: 60, lessons: null, rateCents: 5000, rateFormatted: '$50.00', amountCents: 5000, amountFormatted: '$50.00', status: 'Done' });
    expect(json.payments[1]).toMatchObject({ date: '2026-12-04', from: 'Çağlar Öğüt', amountCents: 1005, amountFormatted: '$10.05', note: 'a, "b"\nc' });
    expect(json.totals).toEqual({ billedCents: 5000 + 7500 + 5010, receivedCents: 2000 + 1005 + 777, lessons: 1 + 1 + 2, minutes: 60 + 90 + 60, balanceCents: 8000 + (12510 - 1005) }); // Ece 100.00 − 20.00, Çağlar 125.10 − 10.05, all time
    expect(jsonText(all({ what: 'summary' }), ctx)).not.toContain('"lessons": [');
  });
});

describe('what and who', () => {
  it('Lessons, Payments, Summary pick their dataset; All has all three in that order', () => {
    expect(all({ what: 'lessons' }).tables.map((t) => t.key)).toEqual(['lessons']);
    expect(all({ what: 'payments' }).tables.map((t) => t.key)).toEqual(['payments']);
    expect(all({ what: 'summary' }).tables.map((t) => t.key)).toEqual(['summary']);
    expect(all().tables.map((t) => t.key)).toEqual(['lessons', 'payments', 'summary']);
  });

  it('every dataset only holds the period', () => {
    const [ls, ps] = all().tables;
    expect(ls.rows.map((r) => r[0])).toEqual(['2026-12-01', '2026-12-04', '2026-12-05', '2026-12-06']);
    expect(ps.rows.map((r) => r[0])).toEqual(['2026-12-02', '2026-12-04', '2026-12-15']); // oldest first
    expect(all({ range: { from: '2026-11-01', to: '2026-11-30' } }).tables[0].rows.map((r) => r[0])).toEqual(['2026-11-10']);
  });

  it('a student gets their own lessons, payments and balance; payday payments are nobody’s', () => {
    const e = all({ owner: { studentId: 's2' } });
    const [ls, ps, sm] = e.tables;
    expect(ls.rows.map((r) => r[2])).toEqual(['Çağlar Öğüt', 'Çağlar Öğüt']);
    expect(ps.rows.map((r) => r[2])).toEqual([1005]);
    expect(sm.rows).toEqual([['Çağlar Öğüt', 'Student', 3, 150, 12510, 1005, 12510 - 1005]]);
    expect(e.figures).toEqual({ billedCents: 12510, receivedCents: 1005, lessons: 3, minutes: 150, balanceCents: 12510 - 1005 });
  });

  it('the summary lists who was billed or paid in the period, biggest first, and drops balances in payday mode', () => {
    const [sm] = all({ what: 'summary' }).tables;
    expect(sm.rows.map((r) => [r[0], r[4]])).toEqual([['Çağlar Öğüt', 12510], ['Ece Şahin', 5000]]);
    const [noBalance] = all({ what: 'summary', balances: false }).tables;
    expect(noBalance.columns.map((c) => c.key)).not.toContain('balance');
    expect(noBalance.rows[0]).toHaveLength(6);
    expect(all({ balances: false }).figures.balanceCents).toBeNull();
  });

  it('all time covers the first to the last date on file; an empty ledger covers today', () => {
    expect(dataBounds(ledger, '2030-01-01')).toEqual({ from: '2026-11-10', to: '2026-12-15' });
    expect(dataBounds({ lessons: [], payments: [] }, '2030-01-01')).toEqual({ from: '2030-01-01', to: '2030-01-01' });
  });

  it('file names carry the dataset, the person without accents, and the period', () => {
    expect(fileStem('lessons', december)).toBe('lessonbook-lessons-2026-12-01_2026-12-31');
    expect(fileStem('all', december, 'Çağlar Öğüt İpek')).toBe('lessonbook-all-caglar-ogut-ipek-2026-12-01_2026-12-31');
  });
});

describe('printable report', () => {
  it('shows the screen’s figures, each dataset with a total row, and escapes text', () => {
    const html = exportHtml(all(), { currency: 'USD', teacherName: 'Ayşe <Hoca>', period: '1 Dec – 31 Dec 2026' });
    const text = html.replace(/<style[\s\S]*<\/style>/, '').replace(/<[^>]+>/g, ' ').replace(/&#(\d+);/g, (_, n: string) => String.fromCharCode(Number(n))).replace(/\s+/g, ' ');
    expect(text).toContain('Earnings report');
    expect(text).toContain('Ayşe <Hoca>');
    expect(text).toContain('Earned $175.10');
    expect(text).toContain('Received $37.82');
    expect(text).toContain('Total $175.10'); // lessons table total: 50.00 + 75.00 + 50.10 + 0
    expect(text).toContain('Total $37.82'); // payments table total
    expect(html).not.toContain('<Hoca>');
  });

  it('says so when a dataset is empty instead of printing a bare header', () => {
    const html = exportHtml(all({ range: { from: '2020-01-01', to: '2020-01-31' }, what: 'payments' }), { currency: 'USD', teacherName: '', period: 'x' });
    expect(html).toContain('Nothing in this period');
    expect(html).not.toContain('class="total"');
  });
});
