/**
 * Sound feedback: short synthesized cues (Web Audio, no assets, no network). `play(cue)` is safe to call from anywhere:
 * it is silent until the first user gesture (autoplay policy), while the page is hidden, when Sounds are off, for the same
 * cue again within 1.5 s and beyond 3 cues in 5 s. Each play varies a little (±15 cents, ±1 dB) so repeats feel played, not
 * stamped. On Safari the audio session is "ambient", so the iPhone silent switch mutes it.
 * The choice (on/off, volume) is device-local (localStorage, never synced): speakers differ per device.
 */
import { useSyncExternalStore } from 'react';

import { type Cue, CUES } from './cues';
import { schedule } from './synth';

export type Volume = 'low' | 'medium';
export interface SoundPrefs {
  enabled: boolean;
  volume: Volume;
}

/** Peak level of a cue at `loud: 1`: -24 dBFS (Normal) and -30 dBFS (Quiet). */
const LEVEL: Record<Volume, number> = { low: 0.0316, medium: 0.0631 };
const SAME_CUE_MS = 1500;
const WINDOW_MS = 5000;
const MAX_IN_WINDOW = 3;
const DEFAULTS: SoundPrefs = { enabled: true, volume: 'medium' };
/** Namespaced: localStorage is shared with every other app on the same origin (GitHub Pages user site). */
export const SOUND_KEY = 'lessonbook.sound';
const KEY = SOUND_KEY;

interface Env {
  storage?: Pick<Storage, 'getItem' | 'setItem'>;
  hidden: () => boolean;
  now: () => number;
  /** A new AudioContext, or undefined where there is none. Only called from a user gesture. */
  create: () => AudioContext | undefined;
  random: () => number;
}

export function createSound(env: Env) {
  let ctx: AudioContext | undefined;
  let prefs = read();
  const last = new Map<Cue, number>();
  let recent: number[] = [];
  const listeners = new Set<() => void>();

  function read(): SoundPrefs {
    try {
      const saved = JSON.parse(env.storage?.getItem(KEY) ?? 'null') as Partial<SoundPrefs> | null;
      return { enabled: saved?.enabled !== false, volume: saved?.volume === 'low' ? 'low' : DEFAULTS.volume };
    } catch {
      return DEFAULTS;
    }
  }

  /** Create or wake the audio context. Browsers allow it only inside a user gesture, so this runs on the first tap or key press. */
  function unlock() {
    if (!prefs.enabled) return;
    ctx ??= env.create();
    if (ctx && ctx.state !== 'running') void ctx.resume().catch(() => undefined);
  }

  /** `preview`: a deliberate press on a play button in Settings; it skips the rate limit (and does not count toward it). */
  function play(cue: Cue, { preview = false } = {}) {
    if (!prefs.enabled || !ctx || env.hidden()) return;
    if (!preview) {
      const now = env.now();
      recent = recent.filter((t) => now - t < WINDOW_MS);
      if (now - (last.get(cue) ?? -Infinity) < SAME_CUE_MS || recent.length >= MAX_IN_WINDOW) return;
      last.set(cue, now);
      recent.push(now);
    }
    if (ctx.state !== 'running') void ctx.resume().catch(() => undefined);
    const spec = CUES[cue];
    const dB = env.random() * 2 - 1; // ±1 dB
    const cents = (env.random() * 2 - 1) * 15;
    schedule(ctx, spec, LEVEL[prefs.volume] * spec.loud * spec.norm * 10 ** (dB / 20), cents);
  }

  function set(patch: Partial<SoundPrefs>) {
    prefs = { ...prefs, ...patch };
    try {
      env.storage?.setItem(KEY, JSON.stringify(prefs));
    } catch {
      // private mode / storage full: the choice then lasts until reload
    }
    unlock(); // the click that turns Sounds on is itself the gesture
    listeners.forEach((fn) => fn());
  }

  return {
    play,
    unlock,
    set,
    get: () => prefs,
    subscribe: (fn: () => void) => {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
  };
}

const browser = typeof document !== 'undefined';
const sound = createSound({
  storage: browser ? safeStorage() : undefined,
  hidden: () => document.hidden,
  now: () => performance.now(),
  random: Math.random,
  create: () => {
    if (typeof AudioContext === 'undefined') return undefined;
    // Safari 17+: "ambient" follows the ring/silent switch and never interrupts the user's music.
    const session = (navigator as { audioSession?: { type: string } }).audioSession;
    if (session) session.type = 'ambient';
    return new AudioContext();
  },
});
if (browser) for (const type of ['pointerdown', 'pointerup', 'keydown', 'touchend']) document.addEventListener(type, sound.unlock, { capture: true, passive: true });

function safeStorage() {
  try {
    return localStorage;
  } catch {
    return undefined; // blocked storage throws on access
  }
}

export const play = sound.play;
export const setSound = sound.set;
export const useSound = () => useSyncExternalStore(sound.subscribe, sound.get);
export { CUE_NAMES, type Cue } from './cues';
