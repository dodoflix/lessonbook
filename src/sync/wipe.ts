import { type SyncTarget, WIPE_MARKER } from './types';

/**
 * "Erase everything" deletes every Lessonbook file in Drive and leaves this small marker instead. A device that
 * synced before the marker (and so may still hold the erased data) must not upload it again by itself: it stops
 * and asks. Nothing is ever erased on another device automatically.
 */
export interface WipeMarker {
  /** ISO time of the erase. */
  at: string;
  /** Device id that erased. */
  by: string;
}

/** Device clocks differ a little: a sync this close before the marker still counts as older. */
const SKEW_MS = 2 * 60_000;

export const wipeMarkerJson = (by: string, at = new Date().toISOString()) => JSON.stringify({ format: 'lessonbook-wiped', at, by });

export function parseWipeMarker(text: string): WipeMarker | null {
  try {
    const m = JSON.parse(text);
    return typeof m?.at === 'string' && typeof m?.by === 'string' && !Number.isNaN(Date.parse(m.at)) ? { at: m.at, by: m.by } : null;
  } catch {
    return null;
  }
}

/**
 * Does the marker concern this device? Only when it has synced before (`lastSyncMs`, 0 = never: it holds nothing that was
 * erased from Drive, a fresh sign-in after an erase starts clean) and the marker is newer than that last sync.
 */
export const isWiped = (marker: WipeMarker, lastSyncMs: number, deviceId: string) =>
  lastSyncMs > 0 && marker.by !== deviceId && Date.parse(marker.at) > lastSyncMs - SKEW_MS;

/**
 * Delete every Lessonbook file in Drive, all devices' snapshots. The marker goes first, so a device that syncs while the
 * deletion runs is stopped instead of re-uploading its data into a half-empty Drive. Throws on any failure (the caller must
 * then keep the local data); running it again finishes the job.
 */
export async function eraseDrive(target: SyncTarget, deviceId: string, now = new Date().toISOString()): Promise<void> {
  const files = await target.list();
  await target.write(WIPE_MARKER, wipeMarkerJson(deviceId, now));
  for (const f of files) if (f.name !== WIPE_MARKER) await target.remove(f.name);
}

/** "Keep this device's data and upload it again": remove the marker so syncing resumes (this device's file is written by the next round). */
export async function removeWipeMarker(target: SyncTarget): Promise<void> {
  if ((await target.list()).some((f) => f.name === WIPE_MARKER)) await target.remove(WIPE_MARKER);
}
