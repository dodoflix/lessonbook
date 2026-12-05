/** Test-only readers for the files the export writes: a ZIP (checked against its own central directory and CRCs) and the sheets of an .xlsx. */
import { crc32 } from 'node:zlib'; // not the writer's own: the check must not share code with what it checks

const utf8 = new TextDecoder();

/** Entries by name. Throws unless the archive is exactly what a reader expects: end record, central directory, local headers and CRCs agree. */
export function unzip(bytes: Uint8Array): Map<string, Uint8Array> {
  const v = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const end = bytes.length - 22; // no archive comment
  if (v.getUint32(end, true) !== 0x06054b50) throw new Error('no end-of-central-directory record');
  const count = v.getUint16(end + 10, true);
  if (v.getUint16(end + 8, true) !== count) throw new Error('entry counts differ');
  let cd = v.getUint32(end + 16, true);
  if (cd + v.getUint32(end + 12, true) !== end) throw new Error('central directory size is wrong');
  const out = new Map<string, Uint8Array>();
  for (let i = 0; i < count; i++) {
    if (v.getUint32(cd, true) !== 0x02014b50) throw new Error('bad central directory record');
    const [method, crc, size, rawSize, nameLen, extraLen, commentLen, at] = [v.getUint16(cd + 10, true), v.getUint32(cd + 16, true), v.getUint32(cd + 20, true), v.getUint32(cd + 24, true), v.getUint16(cd + 28, true), v.getUint16(cd + 30, true), v.getUint16(cd + 32, true), v.getUint32(cd + 42, true)];
    const name = utf8.decode(bytes.subarray(cd + 46, cd + 46 + nameLen));
    if (v.getUint32(at, true) !== 0x04034b50) throw new Error(`bad local header for ${name}`);
    if (utf8.decode(bytes.subarray(at + 30, at + 30 + v.getUint16(at + 26, true))) !== name) throw new Error(`local name differs for ${name}`);
    const start = at + 30 + v.getUint16(at + 26, true) + v.getUint16(at + 28, true);
    const data = bytes.subarray(start, start + size);
    if (method !== 0 || size !== rawSize) throw new Error(`${name} is not stored`);
    if (v.getUint32(at + 14, true) !== crc || crc32(data) !== crc) throw new Error(`CRC mismatch for ${name}`);
    out.set(name, data);
    cd += 46 + nameLen + extraLen + commentLen;
  }
  return out;
}

const unescape = (s: string) => s.replace(/&quot;/g, '"').replace(/&gt;/g, '>').replace(/&lt;/g, '<').replace(/&amp;/g, '&');
const col = (letters: string) => [...letters].reduce((n, ch) => n * 26 + ch.charCodeAt(0) - 64, 0) - 1;

/** Each worksheet as rows of text and numbers (the header row first), by sheet name. Dates read as Excel serials. */
export function readXlsx(bytes: Uint8Array): { name: string; rows: (string | number | null)[][] }[] {
  const files = unzip(bytes);
  const text = (n: string) => utf8.decode(files.get(n) ?? new Uint8Array());
  const names = [...text('xl/workbook.xml').matchAll(/<sheet name="([^"]*)"/g)].map((m) => unescape(m[1]));
  return names.map((name, i) => {
    const rows = [...text(`xl/worksheets/sheet${i + 1}.xml`).matchAll(/<row r="\d+">(.*?)<\/row>/gs)].map((row) => {
      const cells: (string | number | null)[] = [];
      for (const c of row[1].matchAll(/<c r="([A-Z]+)\d+"[^>]*?(?: t="(inlineStr)")?>(.*?)<\/c>/gs)) cells[col(c[1])] = c[2] ? unescape(/<t[^>]*>(.*?)<\/t>/s.exec(c[3])![1]) : Number(/<v>(.*?)<\/v>/.exec(c[3])![1]);
      return Array.from(cells, (v) => v ?? null);
    });
    return { name, rows: rows.map((r) => Array.from({ length: rows[0].length }, (_, k) => r[k] ?? null)) }; // empty trailing cells are not written
  });
}
