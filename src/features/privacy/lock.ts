import { useSyncExternalStore } from 'react';

import { getMeta, setMeta } from '@/db/db';

import { backoffMs, hashPin, type PinRecord, relockDue, verifyPin } from './pin';

/**
 * Optional PIN that hides every earnings amount (not encryption: it keeps them from onlookers).
 * Device-local (meta, never synced). `unlocked` lives in memory only, so a reload locks again.
 */
const PIN = 'earnings_pin';
const TRIES = 'earnings_pin_tries';

interface Tries {
  n: number;
  until: number;
}

let record: PinRecord | null = null;
let tries: Tries = { n: 0, until: 0 };
let unlocked = false;
let snap = { enabled: false, locked: false };
const listeners = new Set<() => void>();

function publish() {
  const next = { enabled: record !== null, locked: record !== null && !unlocked };
  if (next.enabled === snap.enabled && next.locked === snap.locked) return;
  snap = next;
  listeners.forEach((fn) => fn());
}

/** Read the saved PIN once after openDb(): an enabled lock starts locked. */
export async function restoreLock() {
  const [pin, saved] = await Promise.all([getMeta(PIN), getMeta(TRIES)]);
  record = pin ? (JSON.parse(pin) as PinRecord) : null;
  tries = saved ? (JSON.parse(saved) as Tries) : tries;
  unlocked = false;
  publish();
}

export function useEarningsLock() {
  return useSyncExternalStore(
    (fn) => {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
    () => snap,
  );
}

export function lock() {
  unlocked = false;
  publish();
}

let hiddenAt: number | null = null;
document.addEventListener('visibilitychange', () => {
  if (document.hidden) hiddenAt = Date.now();
  else {
    if (relockDue(hiddenAt, Date.now())) lock();
    hiddenAt = null;
  }
});

export type Attempt = { ok: true } | { ok: false; waitMs: number };

/** Check the current PIN with the wrong-PIN wait: more than 5 misses in a row and further tries are refused until the wait is over. */
export async function checkPin(pin: string): Promise<Attempt> {
  if (!record) return { ok: true };
  const wait = tries.until - Date.now();
  if (wait > 0) return { ok: false, waitMs: wait };
  if (await verifyPin(pin, record)) {
    if (tries.n) await setTries({ n: 0, until: 0 });
    return { ok: true };
  }
  const n = tries.n + 1;
  const waitMs = backoffMs(n);
  await setTries({ n, until: waitMs ? Date.now() + waitMs : 0 });
  return { ok: false, waitMs };
}

const setTries = async (next: Tries) => {
  tries = next;
  await setMeta(TRIES, next.n ? JSON.stringify(next) : null);
};

export async function unlock(pin: string): Promise<Attempt> {
  const r = await checkPin(pin);
  if (r.ok) {
    unlocked = true;
    publish();
  }
  return r;
}

/** Turn the lock on (or change the PIN: the caller checked the old one). Stays unlocked for this session. */
export async function setPin(pin: string) {
  const rec = await hashPin(pin);
  await setMeta(PIN, JSON.stringify(rec));
  record = rec;
  unlocked = true;
  publish();
}

/** Turn the lock off (after the PIN was checked, or from "Forgot PIN?"). */
export async function clearPin() {
  await setMeta(PIN, null);
  await setTries({ n: 0, until: 0 });
  record = null;
  publish();
}
