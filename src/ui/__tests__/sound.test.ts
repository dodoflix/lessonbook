import { describe, expect, it, vi } from 'vitest';

import { CUE_NAMES, CUES, type CueSpec, type Cue } from '../cues';
import { createSound } from '../sound';

class Param {
  value = 0;
  setValueAtTime = vi.fn();
  linearRampToValueAtTime = vi.fn();
  exponentialRampToValueAtTime = vi.fn();
}

function setup(over: { hidden?: boolean; stored?: string; random?: number } = {}) {
  const state = { hidden: over.hidden ?? false, now: 0, random: over.random ?? 0.5, store: over.stored as string | undefined };
  const ctx = {
    state: 'suspended',
    currentTime: 0,
    sampleRate: 8000,
    destination: {},
    plays: 0, // cues that reached the speakers
    resume: vi.fn(async () => undefined),
    masters: [] as { gain: Param }[],
    oscillators: [] as { detune: Param }[],
    node() {
      const n = {
        connect: vi.fn((to: unknown) => {
          if (to === ctx.destination) ctx.plays++;
        }),
        disconnect: vi.fn(),
        gain: new Param(),
        frequency: new Param(),
        Q: new Param(),
        detune: new Param(),
        start: vi.fn(),
        stop: vi.fn(),
        type: '',
      };
      return n;
    },
    createGain() {
      const n = ctx.node();
      ctx.masters.push(n);
      return n;
    },
    createOscillator() {
      const n = ctx.node();
      ctx.oscillators.push(n);
      return n;
    },
    createBiquadFilter: () => ctx.node(),
    createBufferSource: () => ctx.node(),
    createBuffer: (_c: number, length: number) => ({ getChannelData: () => new Float32Array(length) }),
  };
  const create = vi.fn(() => ctx as unknown as AudioContext);
  const storage = { getItem: () => state.store ?? null, setItem: (_: string, v: string) => void (state.store = v) };
  const sound = createSound({ storage, hidden: () => state.hidden, now: () => state.now, create, random: () => state.random });
  return { sound, ctx, create, state };
}

describe('sound gating', () => {
  it('creates no audio context until a user gesture', () => {
    const { sound, create, ctx } = setup();
    sound.play('lesson');
    expect(create).not.toHaveBeenCalled();
    expect(ctx.plays).toBe(0);
    sound.unlock();
    expect(create).toHaveBeenCalledTimes(1);
    expect(ctx.resume).toHaveBeenCalled(); // browsers start it suspended
    sound.play('lesson');
    expect(ctx.plays).toBe(1);
  });

  it('is silent while disabled, and does not even create the context', () => {
    const { sound, create, ctx } = setup({ stored: '{"enabled":false}' });
    sound.unlock();
    sound.play('lesson');
    expect(create).not.toHaveBeenCalled();
    expect(ctx.plays).toBe(0);
    sound.set({ enabled: true }); // the toggle click is the gesture
    expect(create).toHaveBeenCalledTimes(1);
    sound.play('lesson');
    expect(ctx.plays).toBe(1);
  });

  it('is silent while the page is hidden', () => {
    const { sound, ctx, state } = setup();
    sound.unlock();
    state.hidden = true;
    sound.play('payment');
    sound.play('payment', { preview: true });
    expect(ctx.plays).toBe(0);
    state.hidden = false;
    sound.play('payment');
    expect(ctx.plays).toBe(1);
  });

  it('persists on/off and volume, and falls back to defaults for a damaged value', () => {
    const { sound, state } = setup();
    sound.set({ volume: 'low' });
    expect(JSON.parse(state.store!)).toEqual({ enabled: true, volume: 'low' });
    expect(setup({ stored: state.store }).sound.get()).toEqual({ enabled: true, volume: 'low' });
    expect(setup({ stored: '{oops' }).sound.get()).toEqual({ enabled: true, volume: 'medium' });
  });
});

describe('rate limit', () => {
  it('lets the same cue play once per 1.5 s, other cues meanwhile', () => {
    const { sound, ctx, state } = setup();
    sound.unlock();
    sound.play('lesson');
    state.now = 1000;
    sound.play('lesson');
    expect(ctx.plays).toBe(1);
    sound.play('error');
    expect(ctx.plays).toBe(2);
    state.now = 1600;
    sound.play('lesson');
    expect(ctx.plays).toBe(3);
  });

  it('plays at most 3 cues in any 5 s, and recovers afterwards', () => {
    const { sound, ctx, state } = setup();
    sound.unlock();
    for (const cue of ['lesson', 'payment', 'milestone', 'syllabus'] as Cue[]) sound.play(cue);
    expect(ctx.plays).toBe(3);
    state.now = 5001;
    sound.play('syllabus');
    expect(ctx.plays).toBe(4);
  });

  it('never limits a preview, and a preview does not use up the allowance', () => {
    const { sound, ctx } = setup();
    sound.unlock();
    for (let i = 0; i < 5; i++) sound.play('lesson', { preview: true });
    expect(ctx.plays).toBe(5);
    sound.play('lesson');
    expect(ctx.plays).toBe(6);
  });
});

describe('humanising', () => {
  const play = (random: number) => {
    const t = setup({ random });
    t.sound.unlock();
    t.sound.play('lesson');
    return { gain: t.ctx.masters[0]!.gain.value, cents: t.ctx.oscillators[0]!.detune.value };
  };
  it('varies pitch by up to ±15 cents and level by up to ±1 dB', () => {
    const [lo, mid, hi] = [play(0), play(0.5), play(1)];
    expect([lo.cents, mid.cents, hi.cents]).toEqual([-15, 0, 15]);
    expect(20 * Math.log10(hi.gain / mid.gain)).toBeCloseTo(1, 5);
    expect(20 * Math.log10(lo.gain / mid.gain)).toBeCloseTo(-1, 5);
  });
  it('plays Normal at -24 dBFS and Quiet 6 dB lower', () => {
    const normal = play(0.5).gain / (CUES.lesson.loud * CUES.lesson.norm);
    expect(20 * Math.log10(normal)).toBeCloseTo(-24, 0);
    const t = setup();
    t.sound.set({ volume: 'low' });
    t.sound.play('lesson');
    expect(20 * Math.log10(t.ctx.masters[0]!.gain.value / (CUES.lesson.loud * CUES.lesson.norm))).toBeCloseTo(-30, 0);
  });
});

/** What a listener hears: pitch register, length, timbre, rhythm. */
function fingerprint(spec: CueSpec) {
  const tones = spec.voices.filter((v) => 'f' in v);
  const weight = tones.reduce((sum, v) => sum + (v.gain ?? 1), 0);
  const register = tones.reduce((sum, v) => sum + Math.log2('f' in v ? v.f : 1) * ((v.gain ?? 1) / weight), 0);
  const tags = new Set<string>();
  for (const v of spec.voices) {
    if ('noise' in v) tags.add(`noise-${v.noise.type}`);
    else {
      tags.add(v.wave ?? 'sine');
      if (v.fm) tags.add('fm');
      if (v.partials) tags.add(`partials${v.partials.length}`);
    }
  }
  if (spec.lp) tags.add(`lp${spec.lp}`);
  return {
    semitones: register * 12,
    length: Math.max(...spec.voices.map((v) => v.at + v.dur)),
    timbre: [...tags].sort().join('+'),
    onsets: new Set(spec.voices.map((v) => v.at)).size,
  };
}

describe('cues', () => {
  const prints = CUE_NAMES.map((name) => [name, fingerprint(CUES[name])] as const);

  it('are told apart: every pair differs in at least 3 of register, length, timbre and rhythm', () => {
    for (const [i, [a, fa]] of prints.entries())
      for (const [b, fb] of prints.slice(i + 1)) {
        const differs = [Math.abs(fa.semitones - fb.semitones) >= 2, Math.abs(fa.length - fb.length) >= 0.04, fa.timbre !== fb.timbre, fa.onsets !== fb.onsets];
        expect(differs.filter(Boolean).length, `${a} vs ${b}`).toBeGreaterThanOrEqual(3);
      }
  });

  it('stay short: milestone ≤ 900 ms, the rest ≤ 500 ms and most ≤ 350 ms', () => {
    for (const [name, f] of prints) expect(f.length, name).toBeLessThanOrEqual(name === 'milestone' ? 0.9 : 0.5);
    expect(prints.filter(([, f]) => f.length <= 0.35).length).toBeGreaterThanOrEqual(prints.length - 2);
  });

  it('start softly (attack ≥ 5 ms) and are never louder than the Normal peak', () => {
    for (const name of CUE_NAMES) {
      const spec: CueSpec = CUES[name];
      expect(spec.loud).toBeLessThanOrEqual(1);
      for (const v of spec.voices) expect(v.attack ?? 0.006).toBeGreaterThanOrEqual(0.005);
    }
  });
});
