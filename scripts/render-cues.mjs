// Renders every sound cue offline in headless Chromium: prints peak dBFS and length per cue, optionally writes WAVs.
//   node scripts/render-cues.mjs [outDir]
// After editing a cue, set its `norm` in src/ui/cues.ts to the "norm" printed here (so `loud: 1` peaks at the volume level).
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { chromium } from '@playwright/test';
import { transformWithOxc } from 'vite';

const js = async (file) => (await transformWithOxc(readFileSync(new URL(`../src/ui/${file}`, import.meta.url), 'utf8'), file)).code;
const NORMAL = 0.0631; // keep in step with LEVEL in src/ui/sound.ts
const outDir = process.argv[2];

const browser = await chromium.launch();
const page = await browser.newPage();
const results = await page.evaluate(
  async ({ cuesJs, synthJs, normal }) => {
    const mod = (src) => import(URL.createObjectURL(new Blob([src], { type: 'text/javascript' })));
    const { CUES } = await mod(cuesJs);
    const { schedule } = await mod(synthJs);
    const rate = 44100;
    const render = async (spec, level) => {
      const ctx = new OfflineAudioContext(1, rate * 1.4, rate);
      schedule(ctx, spec, level, 0, 0);
      return (await ctx.startRendering()).getChannelData(0);
    };
    const out = {};
    for (const [name, spec] of Object.entries(CUES)) {
      let unit = 0; // peak at master gain 1 (the worst of a few renders: the noise differs each time)
      for (let i = 0; i < 5; i++) unit = Math.max(unit, (await render(spec, 1)).reduce((m, x) => Math.max(m, Math.abs(x)), 0));
      const data = await render(spec, normal * spec.loud * spec.norm);
      let peak = 0;
      let end = 0;
      data.forEach((x, i) => {
        peak = Math.max(peak, Math.abs(x));
        if (Math.abs(x) > 1e-4) end = i; // above -80 dBFS
      });
      out[name] = { norm: 1 / unit, peak, ms: Math.round((end / rate) * 1000), samples: Array.from(data.subarray(0, end + 1)) };
    }
    return out;
  },
  { cuesJs: await js('cues.ts'), synthJs: await js('synth.ts'), normal: NORMAL },
);
await browser.close();

if (outDir) mkdirSync(outDir, { recursive: true });
for (const [name, r] of Object.entries(results)) {
  console.log(`${name.padEnd(10)} peak ${(20 * Math.log10(r.peak)).toFixed(1)} dBFS  length ${r.ms} ms  norm ${r.norm.toFixed(3)}`);
  if (outDir) writeFileSync(`${outDir}/${name}.wav`, wav(r.samples));
}

/** 16-bit mono PCM at 44.1 kHz. */
function wav(samples) {
  const buf = Buffer.alloc(44 + samples.length * 2);
  buf.write('RIFF', 0);
  buf.writeUInt32LE(36 + samples.length * 2, 4);
  buf.write('WAVEfmt ', 8);
  buf.writeUInt32LE(16, 16);
  buf.writeUInt16LE(1, 20);
  buf.writeUInt16LE(1, 22);
  buf.writeUInt32LE(44100, 24);
  buf.writeUInt32LE(88200, 28);
  buf.writeUInt16LE(2, 32);
  buf.writeUInt16LE(16, 34);
  buf.write('data', 36);
  buf.writeUInt32LE(samples.length * 2, 40);
  samples.forEach((x, i) => buf.writeInt16LE(Math.round(Math.max(-1, Math.min(1, x)) * 32767), 44 + i * 2));
  return buf;
}
