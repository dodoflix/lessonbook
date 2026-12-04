/**
 * Hybrid logical clock. Stamps are fixed-width strings, so plain string comparison
 * orders them: `${ms 13 digits}.${counter 4 base36}.${deviceId}`.
 * A stamp is always greater than every stamp this device has produced or received,
 * which makes last-writer-wins merges safe against small clock skew between devices.
 */

let lastMs = 0;
let counter = 0;
let device = 'unknown';

const pad = (ms: number, c: number) =>
  `${String(ms).padStart(13, '0')}.${c.toString(36).padStart(4, '0')}`;

export function initClock(deviceId: string, highestSeen?: string | null) {
  device = deviceId;
  if (highestSeen) receive(highestSeen);
}

export function now(): string {
  const wall = Date.now();
  if (wall > lastMs) {
    lastMs = wall;
    counter = 0;
  } else {
    counter++;
  }
  return `${pad(lastMs, counter)}.${device}`;
}

/** Fold a remote stamp into the clock so later local stamps sort after it. */
export function receive(stamp: string) {
  const [msPart, cPart] = stamp.split('.');
  const ms = Number(msPart);
  const c = parseInt(cPart ?? '0', 36);
  if (!Number.isFinite(ms)) return;
  if (ms > lastMs || (ms === lastMs && c > counter)) {
    lastMs = ms;
    counter = c;
  }
}
