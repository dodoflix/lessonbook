/**
 * Renders a cue into any Web Audio context (live or offline): voices → master gain → low-pass → destination.
 * No globals, so scripts and tests can render it too.
 */
import type { CueSpec, Noise, Tone } from './cues';

const MIN_ATTACK = 0.005;
const FLOOR = 0.0001;

/** Schedule `cue` at `when`; `level` is the master gain, `cents` a pitch offset for the whole cue. Frees its nodes when done. */
export function schedule(ctx: BaseAudioContext, cue: CueSpec, level: number, cents: number, when = ctx.currentTime + 0.02) {
  const master = ctx.createGain();
  master.gain.value = level;
  const lp = ctx.createBiquadFilter();
  lp.type = 'lowpass';
  lp.frequency.value = cue.lp ?? 4500;
  master.connect(lp);
  lp.connect(ctx.destination);

  let last: AudioScheduledSourceNode | undefined;
  let end = -1;
  for (const v of cue.voices) {
    const source = 'noise' in v ? noise(ctx, master, v, when) : tone(ctx, master, v, when, cents);
    if (v.at + v.dur > end) [last, end] = [source, v.at + v.dur];
  }
  if (last) last.onended = () => lp.disconnect();
}

/** A gain that rises over the attack and decays exponentially to silence over `dur`: no clicks. */
function envelope(ctx: BaseAudioContext, out: AudioNode, at: number, attack: number, dur: number, peak: number) {
  const amp = ctx.createGain();
  amp.gain.setValueAtTime(FLOOR, at);
  amp.gain.linearRampToValueAtTime(peak, at + attack);
  amp.gain.exponentialRampToValueAtTime(FLOOR, at + dur);
  amp.connect(out);
  return amp;
}

function osc(ctx: BaseAudioContext, to: AudioNode, wave: OscillatorType, f: number, at: number, dur: number, cents: number) {
  const o = ctx.createOscillator();
  o.type = wave;
  o.frequency.setValueAtTime(f, at);
  o.detune.value = cents;
  o.connect(to);
  o.start(at);
  o.stop(at + dur + 0.02);
  return o;
}

function tone(ctx: BaseAudioContext, out: AudioNode, v: Tone, t0: number, cents: number) {
  const at = t0 + v.at;
  const attack = Math.max(MIN_ATTACK, v.attack ?? 0.006);
  const gain = v.gain ?? 1;
  const amp = envelope(ctx, out, at, attack, v.dur, gain);
  const main = osc(ctx, amp, v.wave ?? 'sine', v.f, at, v.dur, cents);
  for (const p of v.partials ?? []) {
    const pa = envelope(ctx, out, at, attack, v.dur * (p.decay ?? 1), gain * p.gain);
    osc(ctx, pa, 'sine', v.f * p.ratio, at, v.dur, cents);
  }
  if (v.fm) {
    const depth = ctx.createGain(); // the modulation depth fades with the note, so the bell turns into a pure tone
    depth.gain.setValueAtTime(v.f * v.fm.index, at);
    depth.gain.exponentialRampToValueAtTime(FLOOR, at + v.dur);
    osc(ctx, depth, 'sine', v.f * v.fm.ratio, at, v.dur, cents);
    depth.connect(main.frequency);
  }
  return main;
}

function noise(ctx: BaseAudioContext, out: AudioNode, v: Noise, t0: number) {
  const at = t0 + v.at;
  const buffer = ctx.createBuffer(1, Math.ceil(ctx.sampleRate * (v.dur + 0.02)), ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  const src = ctx.createBufferSource();
  src.buffer = buffer;
  const filter = ctx.createBiquadFilter();
  filter.type = v.noise.type;
  filter.frequency.value = v.noise.f;
  filter.Q.value = v.noise.q ?? 0.7;
  src.connect(filter);
  filter.connect(envelope(ctx, out, at, Math.max(MIN_ATTACK, v.attack ?? MIN_ATTACK), v.dur, v.gain ?? 1));
  src.start(at);
  src.stop(at + v.dur + 0.02);
  return src;
}
