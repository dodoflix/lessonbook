/** What is stored for a PIN: never the PIN itself. PBKDF2-SHA256 over a random per-PIN salt (base64). */
export interface PinRecord {
  salt: string;
  hash: string;
  iterations: number;
}

export const PIN_PATTERN = /^\d{4,6}$/;
export const ITERATIONS = 150_000;

/** Failures allowed before the waiting starts. */
const FREE_TRIES = 5;
const BASE_WAIT_MS = 30_000;
const MAX_WAIT_MS = 3_600_000;
/** Hidden this long (tab in the background, phone locked) and the earnings lock again. */
export const RELOCK_AFTER_MS = 5 * 60_000;

/** How long to wait after the `failures`-th wrong PIN in a row: 0 up to 5, then 30 s, 1 min, 2 min… capped at 1 h. */
export const backoffMs = (failures: number) => (failures < FREE_TRIES ? 0 : Math.min(MAX_WAIT_MS, BASE_WAIT_MS * 2 ** (failures - FREE_TRIES)));

/** Whether coming back to the tab after `hiddenAt` should lock again. */
export const relockDue = (hiddenAt: number | null, now: number) => hiddenAt !== null && now - hiddenAt >= RELOCK_AFTER_MS;

const toB64 = (b: Uint8Array) => btoa(String.fromCharCode(...b));
const fromB64 = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));

async function derive(pin: string, salt: Uint8Array<ArrayBuffer>, iterations: number) {
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(pin), 'PBKDF2', false, ['deriveBits']);
  return new Uint8Array(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations }, key, 256));
}

export async function hashPin(pin: string, iterations = ITERATIONS): Promise<PinRecord> {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  return { salt: toB64(salt), hash: toB64(await derive(pin, salt, iterations)), iterations };
}

/** Compares the derived bytes without stopping at the first difference. */
export async function verifyPin(pin: string, rec: PinRecord): Promise<boolean> {
  const got = await derive(pin, fromB64(rec.salt) as Uint8Array<ArrayBuffer>, rec.iterations);
  const want = fromB64(rec.hash);
  let diff = got.length ^ want.length;
  for (let i = 0; i < got.length; i++) diff |= got[i] ^ (want[i] ?? 0);
  return diff === 0;
}
