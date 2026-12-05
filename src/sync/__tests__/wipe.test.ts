import { type Store, syncRound } from '../engine';
import type { RemoteFile, SyncTarget, Tables } from '../types';
import { WIPE_MARKER } from '../types';
import { eraseDrive, isWiped, parseWipeMarker, removeWipeMarker, wipeMarkerJson } from '../wipe';

/** A folder with a call log; `failOn` makes one operation fail like a dropped connection. */
class Folder implements SyncTarget {
  files = new Map<string, { text: string; v: number }>();
  log: string[] = [];
  failOn: string | null = null;
  async list(): Promise<RemoteFile[]> {
    this.log.push('list');
    return [...this.files].map(([name, f]) => ({ name, version: String(f.v) }));
  }
  async read(name: string) {
    return this.files.get(name)!.text;
  }
  async write(name: string, text: string) {
    this.log.push(`write ${name}`);
    if (this.failOn === `write ${name}`) throw new Error('offline');
    this.files.set(name, { text, v: (this.files.get(name)?.v ?? 0) + 1 });
  }
  async remove(name: string) {
    this.log.push(`remove ${name}`);
    if (this.failOn === `remove ${name}`) throw new Error('offline');
    this.files.delete(name);
  }
}

const AT = '2026-12-04T10:00:00.000Z';
const minutes = (n: number) => Date.parse(AT) + n * 60_000;
const marker = { at: AT, by: 'dev-a' };

test('Drive erase: every device file goes, the marker is written first, and a failure stops it', async () => {
  const drive = new Folder();
  for (const n of ['lessonbook-a.json', 'lessonbook-b.json', 'lessonbook-c.json']) await drive.write(n, '{}');
  drive.log = [];
  await eraseDrive(drive, 'a', AT);
  expect([...drive.files.keys()]).toEqual([WIPE_MARKER]);
  expect(drive.log[1]).toBe(`write ${WIPE_MARKER}`); // before any removal: a device syncing meanwhile is stopped, not left to re-upload
  expect(parseWipeMarker(drive.files.get(WIPE_MARKER)!.text)).toEqual({ at: AT, by: 'a' });

  const broken = new Folder();
  for (const n of ['lessonbook-a.json', 'lessonbook-b.json']) await broken.write(n, '{}');
  broken.failOn = 'remove lessonbook-b.json';
  await expect(eraseDrive(broken, 'a', AT)).rejects.toThrow('offline'); // the caller keeps the local data
  broken.failOn = null;
  await eraseDrive(broken, 'a', AT); // and a retry finishes the job
  expect([...broken.files.keys()]).toEqual([WIPE_MARKER]);

  const down = new Folder();
  await down.write('lessonbook-a.json', '{}');
  down.failOn = `write ${WIPE_MARKER}`;
  await expect(eraseDrive(down, 'a', AT)).rejects.toThrow();
  expect([...down.files.keys()]).toEqual(['lessonbook-a.json']); // nothing was deleted
});

test('the marker concerns a device only when it synced before it', () => {
  expect(isWiped(marker, minutes(-30), 'dev-b')).toBe(true); // synced half an hour before the erase
  expect(isWiped(marker, minutes(-1), 'dev-b')).toBe(true); // within the clock-skew allowance
  expect(isWiped(marker, minutes(10), 'dev-b')).toBe(false); // synced after: it saw the erase and took part
  expect(isWiped(marker, 0, 'dev-b')).toBe(false); // never synced: a fresh sign-in after the erase starts clean
  expect(isWiped(marker, minutes(-30), 'dev-a')).toBe(false); // the device that erased
  expect(parseWipeMarker('{"at":"not a date","by":"x"}')).toBeNull();
  expect(parseWipeMarker('half a fi')).toBeNull();
});

function device(id: string, lastSync: number | null): Store & { meta: Map<string, string>; wrote: number } {
  const meta = new Map<string, string>(lastSync ? [['sync_last', String(lastSync)]] : []);
  return {
    deviceId: id,
    deviceName: id,
    meta,
    wrote: 0,
    readAll: async () => ({ students: [{ id: 's1', updated_at: '1796000000000.0000.' + id, deleted: 0, name: 'Ece' }] }) as Tables,
    apply: async () => undefined,
    getMeta: async (k) => meta.get(k) ?? null,
    setMeta: async (k, v) => void (v === null ? meta.delete(k) : meta.set(k, v)),
  };
}

test('a device that synced before the erase stops (nothing merged, nothing uploaded); keeping its data removes the marker and uploads again', async () => {
  const drive = new Folder();
  await drive.write('lessonbook-b.json', '{}');
  await eraseDrive(drive, 'a', AT);
  drive.log = [];
  const b = device('b', minutes(-30));

  const r = await syncRound(drive, b);
  expect(r).toMatchObject({ wiped: { at: AT, by: 'a' }, merged: 0, wrote: false });
  expect(drive.log.some((l) => l.startsWith('write'))).toBe(false);
  expect([...drive.files.keys()]).toEqual([WIPE_MARKER]);
  // still stopped the next time: the decision is not cached
  expect((await syncRound(drive, b)).wiped).toBeDefined();

  await removeWipeMarker(drive);
  expect([...drive.files.keys()]).toEqual([]);
  const after = await syncRound(drive, b);
  expect(after.wiped).toBeUndefined();
  expect(after.wrote).toBe(true);
  expect([...drive.files.keys()]).toEqual(['lessonbook-b.json']);
});

test('an older marker is ignored, remembered, and never mistaken for a device file', async () => {
  const drive = new Folder();
  await drive.write(WIPE_MARKER, wipeMarkerJson('dev-a', AT));
  const c = device('c', minutes(5)); // synced after the erase
  const r = await syncRound(drive, c);
  expect(r.wiped).toBeUndefined();
  expect(r.skipped).toBe(0); // the marker is not parsed as a snapshot
  expect([...drive.files.keys()].sort()).toEqual(['lessonbook-c.json', WIPE_MARKER]);
  drive.log = [];
  await syncRound(drive, c);
  expect(drive.log).toEqual(['list']); // the marker is not read again, own file unchanged
});

test('a device that never synced, or erased, is not stopped by the marker', async () => {
  const drive = new Folder();
  await drive.write(WIPE_MARKER, wipeMarkerJson('dev-a', AT));
  expect((await syncRound(drive, device('fresh', null))).wiped).toBeUndefined();
  expect((await syncRound(drive, device('dev-a', minutes(-30)))).wiped).toBeUndefined();
});
