/**
 * The sound palette. Each cue has its own character (register, timbre, rhythm, length) so you can tell them apart without
 * looking: a warm marimba pluck, a bright FM "coin", a glassy arpeggio, a soft rising pair, a muffled thump, two wood ticks.
 * Pure data (no browser APIs), so tests and e2e can import it.
 *
 * Levels: `loud` is the intended loudness of a cue relative to the others (1 = the volume setting's peak, Normal -24 dBFS,
 * Quiet -30 dBFS); `norm` is measured so that `loud: 1` really peaks there (`node scripts/render-cues.mjs` renders every cue
 * offline and prints the peak; set `norm = norm / peak` after editing a cue).
 */
interface Voice {
  /** Start offset in seconds. */
  at: number;
  /** Length in seconds; the note rings out over it with an exponential decay. */
  dur: number;
  /** 0..1 relative to the other voices of the cue, default 1. */
  gain?: number;
  /** Attack in seconds, default 6 ms (never shorter than 5: no clicks). */
  attack?: number;
}

export interface Tone extends Voice {
  /** Frequency in Hz. */
  f: number;
  wave?: 'sine' | 'triangle';
  /** Quick-decaying overtones: `ratio` × f, `gain` relative to the note, `decay` as a fraction of the note length. */
  partials?: { ratio: number; gain: number; decay?: number }[];
  /** Frequency modulation (bell / coin): modulator at `ratio` × f, `index` = depth in multiples of f, fading with the note. */
  fm?: { ratio: number; index: number };
}

/** Filtered noise: the mallet knock, the thump's body, the wood tick. */
export interface Noise extends Voice {
  noise: { type: 'bandpass' | 'lowpass'; f: number; q?: number };
}

export type Voices = (Tone | Noise)[];
export interface CueSpec {
  loud: number;
  norm: number;
  /** Low-pass of the whole cue in Hz (default 4500: nothing harsh). */
  lp?: number;
  voices: Voices;
}

const pluck = [{ ratio: 4, gain: 0.35, decay: 0.3 }]; // a marimba bar's 1:4 overtone, gone almost at once

export const CUES = {
  /** Warm, short two-note marimba pluck, mid-low register. */
  lesson: {
    loud: 1,
    norm: 0.774,
    voices: [
      { noise: { type: 'bandpass', f: 1800, q: 1 }, at: 0, dur: 0.03, gain: 0.12 },
      { f: 392, at: 0, dur: 0.22, partials: pluck },
      { f: 587.33, at: 0.1, dur: 0.24, gain: 0.9, partials: pluck },
    ],
  },
  /** Bright, soft FM "coin" that shimmers upward; the highest register of the set. */
  payment: {
    loud: 0.9,
    norm: 0.796,
    voices: [
      { f: 987.77, at: 0, dur: 0.1, gain: 0.7, fm: { ratio: 2.4, index: 1.6 } },
      { f: 1318.5, at: 0.06, dur: 0.24, fm: { ratio: 3.5, index: 2 }, partials: [{ ratio: 2, gain: 0.2, decay: 0.4 }] },
      { f: 2637, at: 0.12, dur: 0.14, gain: 0.25 },
    ],
  },
  /** Short happy arpeggio of glassy triangles with a gentle tail on the top note. */
  milestone: {
    loud: 1,
    norm: 0.882,
    voices: [
      { f: 523.25, at: 0, dur: 0.3, gain: 0.7, wave: 'triangle' },
      { f: 659.25, at: 0.09, dur: 0.3, gain: 0.8, wave: 'triangle' },
      { f: 783.99, at: 0.18, dur: 0.35, gain: 0.9, wave: 'triangle' },
      {
        f: 1046.5,
        at: 0.27,
        dur: 0.6,
        wave: 'triangle',
        partials: [
          { ratio: 2, gain: 0.3 },
          { ratio: 3, gain: 0.12, decay: 0.5 },
        ],
      },
    ],
  },
  /** A rising completion pair of soft sines, quieter and slower than the milestone. */
  syllabus: {
    loud: 0.75,
    norm: 0.899,
    voices: [
      { f: 587.33, at: 0, dur: 0.28, attack: 0.012, gain: 0.8, partials: [{ ratio: 2, gain: 0.2, decay: 0.6 }] },
      { f: 880, at: 0.17, dur: 0.3, attack: 0.012, partials: [{ ratio: 2, gain: 0.2, decay: 0.6 }] },
    ],
  },
  /** A soft, low, muffled thump: no pitch glide, just a rounded knock. */
  delete: {
    loud: 0.85,
    norm: 1.082,
    lp: 900,
    voices: [
      { noise: { type: 'lowpass', f: 400 }, at: 0, dur: 0.06, gain: 0.5 },
      { f: 165, at: 0, dur: 0.17, wave: 'triangle' },
    ],
  },
  /** Wrong PIN: two very quiet, muted wood ticks. */
  error: {
    loud: 0.7,
    norm: 1.622,
    lp: 3000,
    voices: [
      { noise: { type: 'bandpass', f: 1400, q: 5 }, at: 0, dur: 0.03 },
      { f: 900, at: 0, dur: 0.03, gain: 0.5 },
      { noise: { type: 'bandpass', f: 1400, q: 5 }, at: 0.1, dur: 0.03, gain: 0.7 },
      { f: 900, at: 0.1, dur: 0.03, gain: 0.35 },
    ],
  },
} satisfies Record<string, CueSpec>;

export type Cue = keyof typeof CUES;
export const CUE_NAMES = Object.keys(CUES) as Cue[];
