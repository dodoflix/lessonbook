/** A ZIP archive with every entry stored (not compressed): all a .xlsx or a bundle of CSVs needs, and no dependency. */
export interface ZipEntry {
  name: string;
  data: Uint8Array;
}

const TABLE = Uint32Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});

export function crc32(bytes: Uint8Array): number {
  let c = 0xffffffff;
  for (const b of bytes) c = TABLE[(c ^ b) & 255] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

const utf8 = new TextEncoder();

/** Entries are named in UTF-8 (general-purpose flag bit 11); `date` is the modification time every entry gets. */
export function zip(entries: ZipEntry[], date = new Date()): Uint8Array<ArrayBuffer> {
  const dosTime = (date.getHours() << 11) | (date.getMinutes() << 5) | (date.getSeconds() >> 1);
  const dosDate = (Math.max(date.getFullYear() - 1980, 0) << 9) | ((date.getMonth() + 1) << 5) | date.getDate();
  const names = entries.map((e) => utf8.encode(e.name));
  const local = entries.reduce((n, e, i) => n + 30 + names[i].length + e.data.length, 0);
  const central = names.reduce((n, nm) => n + 46 + nm.length, 0);
  const out = new Uint8Array(local + central + 22);
  const view = new DataView(out.buffer);
  const u16 = (at: number, v: number) => view.setUint16(at, v, true);
  const u32 = (at: number, v: number) => view.setUint32(at, v, true);
  let at = 0;
  let cd = local;
  entries.forEach((e, i) => {
    const crc = crc32(e.data);
    const name = names[i];
    // Local file header, then the data.
    u32(at, 0x04034b50);
    u16(at + 4, 20); // version needed
    u16(at + 6, 0x0800);
    u16(at + 8, 0); // method: stored
    u16(at + 10, dosTime);
    u16(at + 12, dosDate);
    u32(at + 14, crc);
    u32(at + 18, e.data.length);
    u32(at + 22, e.data.length);
    u16(at + 26, name.length);
    out.set(name, at + 30);
    out.set(e.data, at + 30 + name.length);
    // Central directory record pointing back at it.
    u32(cd, 0x02014b50);
    u16(cd + 4, 20); // version made by
    u16(cd + 6, 20);
    u16(cd + 8, 0x0800);
    u16(cd + 12, dosTime);
    u16(cd + 14, dosDate);
    u32(cd + 16, crc);
    u32(cd + 20, e.data.length);
    u32(cd + 24, e.data.length);
    u16(cd + 28, name.length);
    u32(cd + 42, at);
    out.set(name, cd + 46);
    at += 30 + name.length + e.data.length;
    cd += 46 + name.length;
  });
  // End of central directory.
  u32(cd, 0x06054b50);
  u16(cd + 8, entries.length);
  u16(cd + 10, entries.length);
  u32(cd + 12, central);
  u32(cd + 16, local);
  return out;
}
