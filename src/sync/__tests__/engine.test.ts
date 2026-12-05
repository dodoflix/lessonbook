import { type Store, syncRound } from '../engine';
import { completionLessonId } from '@/features/capture/schedule';

import { merge } from '../merge';
import type { RemoteFile, Row, SyncTarget, Tables } from '../types';

/** Shared folder / drive: files by name, version bumps on every write. */
class MemoryTarget implements SyncTarget {
  files = new Map<string, { text: string; v: number }>();
  async list(): Promise<RemoteFile[]> {
    return [...this.files].map(([name, f]) => ({ name, version: String(f.v) }));
  }
  async read(name: string) {
    return this.files.get(name)!.text;
  }
  async write(name: string, text: string) {
    this.files.set(name, { text, v: (this.files.get(name)?.v ?? 0) + 1 });
  }
  async remove(name: string) {
    this.files.delete(name);
  }
}

let clock = 1_800_000_000_000;
class Device implements Store {
  tables: Tables = {};
  meta = new Map<string, string>();
  constructor(public deviceId: string, public deviceName = deviceId) {}
  stamp = () => `${String(++clock).padStart(13, '0')}.0000.${this.deviceId}`;
  async readAll() {
    return structuredClone(this.tables);
  }
  async apply(changes: Tables) {
    this.tables = merge(this.tables, changes).merged; // the real store guards the same way in SQL
  }
  async getMeta(k: string) {
    return this.meta.get(k) ?? null;
  }
  async setMeta(k: string, v: string | null) {
    if (v === null) this.meta.delete(k);
    else this.meta.set(k, v);
  }
  edit(id: string, name: string, deleted: 0 | 1 = 0) {
    const rows = (this.tables.students ??= []);
    const row: Row = { id, updated_at: this.stamp(), deleted, name, subject: '', color: 0, rate_cents: null, guardian_name: '', guardian_contact: '', contact: '', notes: '', archived: 0, created_at: '' };
    const i = rows.findIndex((r) => r.id === id);
    if (i < 0) rows.push(row);
    else rows[i] = row;
  }
  view = () => Object.fromEntries((this.tables.students ?? []).map((r) => [r.id, `${r.name}${r.deleted ? ' (deleted)' : ''}`]));
}

test('two devices converge on same and different rows, including deletes', async () => {
  const folder = new MemoryTarget();
  const a = new Device('aaaaaaaa');
  const b = new Device('bbbbbbbb');

  a.edit('s1', 'Ada');
  a.edit('s2', 'Ben');
  await syncRound(folder, a);
  await syncRound(folder, b);
  expect(b.view()).toEqual({ s1: 'Ada', s2: 'Ben' });

  // concurrent: both edit s1 (b later), a adds s3, b deletes s2
  a.edit('s1', 'Ada A.');
  a.edit('s3', 'Cem');
  b.edit('s1', 'Ada B.');
  b.edit('s2', 'Ben', 1);
  await syncRound(folder, a);
  await syncRound(folder, b);
  await syncRound(folder, a);
  const want = { s1: 'Ada B.', s2: 'Ben (deleted)', s3: 'Cem' };
  expect(a.view()).toEqual(want);
  expect(b.view()).toEqual(want);
});

test('unchanged data is not rewritten; a corrupt peer file is skipped, not fatal', async () => {
  const folder = new MemoryTarget();
  const a = new Device('aaaaaaaa');
  a.edit('s1', 'Ada');
  expect((await syncRound(folder, a)).wrote).toBe(true);
  expect((await syncRound(folder, a)).wrote).toBe(false);

  await folder.write('lessonbook-cccccccc.json', '{"format":"lessonbook-sync","vers');
  const b = new Device('bbbbbbbb');
  const r = await syncRound(folder, b);
  expect(r).toMatchObject({ merged: 1, skipped: 1 });
  expect(b.view()).toEqual({ s1: 'Ada' });

  // once the peer finishes uploading, the next round picks it up
  const c = new Device('cccccccc');
  c.edit('s9', 'Zed');
  const full = new MemoryTarget();
  await syncRound(full, c);
  await folder.write('lessonbook-cccccccc.json', await full.read('lessonbook-cccccccc.json'));
  await syncRound(folder, b);
  expect(b.view()).toEqual({ s1: 'Ada', s9: 'Zed' });
});

test('"conflicted copy" files are merged like any other', async () => {
  const folder = new MemoryTarget();
  const a = new Device('aaaaaaaa');
  a.edit('s1', 'Ada');
  await syncRound(folder, a);
  await folder.write('lessonbook-aaaaaaaa (conflicted copy).json', await folder.read('lessonbook-aaaaaaaa.json'));
  const b = new Device('bbbbbbbb');
  await syncRound(folder, b);
  expect(b.view()).toEqual({ s1: 'Ada' });
});

test('completing the same session on two devices before syncing yields one lesson', async () => {
  const drive = new MemoryTarget();
  const a = new Device('aaaaaaaa');
  const b = new Device('bbbbbbbb');
  const id = completionLessonId('slot1:2026-12-08');
  const complete = (d: Device, topic: string) =>
    (d.tables.lessons ??= []).push({ id, updated_at: d.stamp(), deleted: 0, date: '2026-12-08', student_id: 's1', topic, duration_min: 60, rate_cents: 4000, status: 'done', billable: 1, event_key: 'slot1:2026-12-08' });

  complete(a, 'Fractions');
  complete(b, 'Fractions & decimals'); // later stamp wins
  await syncRound(drive, a);
  await syncRound(drive, b);
  await syncRound(drive, a);

  for (const d of [a, b]) {
    expect(d.tables.lessons).toHaveLength(1);
    expect(d.tables.lessons![0].topic).toBe('Fractions & decimals');
  }
});
