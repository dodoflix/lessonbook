// Drive the Export sheet and read back what it downloads (Excel, CSV, ZIP, JSON) with readers that share no code with the app.
import { readFileSync } from 'node:fs';
import { crc32 } from 'node:zlib';

import { expect } from '@playwright/test';

import { type App, exact } from './app';
import { pickRadio } from './ui';

export interface ExportChoice {
  what?: 'lessons' | 'payments' | 'summary' | 'all';
  period?: 'current' | 'custom' | 'all';
  from?: string;
  to?: string;
  format?: 'xlsx' | 'csv' | 'pdf' | 'json';
  delimiter?: 'comma' | 'semicolon';
}

/** The Earnings tab's "Export earnings" button. */
export async function openExport(app: App) {
  await app.page.getByRole('button', { name: exact(app.t('money.export.action')) }).click();
  await expect(app.sheet).toBeVisible();
}

/** Set the options of the open Export sheet. */
export async function choose(app: App, o: ExportChoice) {
  const { sheet, t } = app;
  const radio = (key: string) => sheet.getByRole('radio', { name: exact(t(key)) });
  if (o.what) await sheet.getByRole('button', { name: exact(t(`money.export.what.${o.what}`)) }).click();
  if (o.period) await pickRadio(radio(`money.export.period.${o.period}`));
  if (o.from) await sheet.getByLabel(t('money.export.period.from'), { exact: true }).fill(o.from);
  if (o.to) await sheet.getByLabel(t('money.export.period.to'), { exact: true }).fill(o.to);
  if (o.format) await pickRadio(radio(`money.export.format.${o.format}`));
  if (o.delimiter) await pickRadio(radio(`money.export.delimiter.${o.delimiter}`));
}

export const submit = (app: App) => app.sheet.getByRole('button', { name: exact(app.t('money.export.submit')) });

/** Choose options, press Export and return the downloaded file; the sheet closes itself. */
export async function exportFile(app: App, o: ExportChoice = {}) {
  await choose(app, o);
  const [file] = await Promise.all([app.page.waitForEvent('download'), submit(app).click()]);
  await expect(app.dialogs).toHaveCount(0);
  const bytes = readFileSync(await file.path());
  return { name: file.suggestedFilename(), bytes, text: bytes.toString('utf8') };
}

/** Entries of a stored ZIP, after checking its end record, central directory, local headers and CRC-32s (Node's own zlib.crc32). */
export function unzip(bytes: Buffer): Map<string, Buffer> {
  const end = bytes.length - 22;
  expect(bytes.readUInt32LE(end), 'end of central directory').toBe(0x06054b50);
  const count = bytes.readUInt16LE(end + 10);
  let cd = bytes.readUInt32LE(end + 16);
  expect(cd + bytes.readUInt32LE(end + 12), 'central directory size').toBe(end);
  const out = new Map<string, Buffer>();
  for (let i = 0; i < count; i++) {
    expect(bytes.readUInt32LE(cd)).toBe(0x02014b50);
    const [method, crc, size, nameLen, extraLen, commentLen, at] = [bytes.readUInt16LE(cd + 10), bytes.readUInt32LE(cd + 16), bytes.readUInt32LE(cd + 20), bytes.readUInt16LE(cd + 28), bytes.readUInt16LE(cd + 30), bytes.readUInt16LE(cd + 32), bytes.readUInt32LE(cd + 42)];
    const name = bytes.subarray(cd + 46, cd + 46 + nameLen).toString('utf8');
    expect(bytes.readUInt32LE(at), `local header of ${name}`).toBe(0x04034b50);
    const start = at + 30 + bytes.readUInt16LE(at + 26) + bytes.readUInt16LE(at + 28);
    const data = bytes.subarray(start, start + size);
    expect(method, `${name} is stored`).toBe(0);
    expect(crc32(data), `CRC of ${name}`).toBe(crc);
    out.set(name, data);
    cd += 46 + nameLen + extraLen + commentLen;
  }
  return out;
}

export type Cell = string | number | null;
const unescape = (s: string) => s.replace(/&quot;/g, '"').replace(/&gt;/g, '>').replace(/&lt;/g, '<').replace(/&amp;/g, '&');
const column = (letters: string) => [...letters].reduce((n, ch) => n * 26 + ch.charCodeAt(0) - 64, 0) - 1;

/** The worksheets of an .xlsx as rows (header first). Numbers stay numbers (a date is its Excel serial); an empty cell is null. */
export function readXlsx(bytes: Buffer): { name: string; rows: Cell[][] }[] {
  const files = unzip(bytes);
  const xml = (n: string) => files.get(n)?.toString('utf8') ?? '';
  expect([...files.keys()]).toContain('[Content_Types].xml');
  return [...xml('xl/workbook.xml').matchAll(/<sheet name="([^"]*)"/g)].map((m, i) => {
    const rows = [...xml(`xl/worksheets/sheet${i + 1}.xml`).matchAll(/<row r="\d+">(.*?)<\/row>/gs)].map((row) => {
      const cells: Cell[] = [];
      for (const c of row[1].matchAll(/<c r="([A-Z]+)\d+"[^>]*?(?: t="(inlineStr)")?>(.*?)<\/c>/gs)) cells[column(c[1])] = c[2] ? unescape(/<t[^>]*>(.*?)<\/t>/s.exec(c[3])![1]) : Number(/<v>(.*?)<\/v>/.exec(c[3])![1]);
      return cells;
    });
    return { name: unescape(m[1]), rows: rows.map((r) => Array.from({ length: rows[0].length }, (_, k) => r[k] ?? null)) };
  });
}

/** Excel's date number for `YYYY-MM-DD`. */
export const serial = (iso: string) => Date.UTC(+iso.slice(0, 4), +iso.slice(5, 7) - 1, +iso.slice(8, 10)) / 86_400_000 + 25_569;

/** Whole cents from a unit amount a spreadsheet holds (50.1 → 5010). */
export const cents = (units: Cell | string) => Math.round(Number(String(units).replace(',', '.')) * 100);
export const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0);
