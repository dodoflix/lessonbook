import type { Page } from '@playwright/test';

import { type Cue, CUE_NAMES, CUES } from '../src/ui/cues';
import { expect, test } from './fixtures';
import { lessonRow, openLog, pickOwner, saveSheet } from './flows';
import { pickRadio } from './ui';

/**
 * A recording AudioContext. Each play connects its output filter to the destination, then creates its oscillators, so
 * `bursts` holds one array of oscillator frequencies per cue played (the first is the cue's first note).
 */
const stubAudio = (page: Page) =>
  page.addInitScript(() => {
    const audio = { created: 0, bursts: [] as number[][] };
    Reflect.set(window, '__audio', audio);
    class Node {
      constructor(readonly ctx?: Ctx) {}
      gain = { value: 0, setValueAtTime() {}, linearRampToValueAtTime() {}, exponentialRampToValueAtTime() {} };
      frequency = { value: 0, setValueAtTime: (f: number) => audio.bursts.at(-1)?.push(f), exponentialRampToValueAtTime() {} };
      Q = { value: 0 };
      detune = { value: 0 };
      buffer: unknown = null;
      type = '';
      onended: (() => void) | null = null;
      connect<T>(to: T): T {
        if (to === this.ctx?.destination) audio.bursts.push([]);
        return to;
      }
      disconnect() {}
      start() {}
      stop() {}
    }
    class Ctx {
      state = 'running';
      currentTime = 0;
      destination = {};
      sampleRate = 8000;
      constructor() {
        audio.created++;
      }
      resume = async () => undefined;
      createGain = () => new Node(this);
      createOscillator = () => new Node(this);
      createBiquadFilter = () => new Node(this);
      createBufferSource = () => new Node(this);
      createBuffer = (_c: number, length: number) => ({ getChannelData: () => new Float32Array(length) });
    }
    Reflect.set(window, 'AudioContext', Ctx);
  });

const heard = (page: Page) => page.evaluate(() => (Reflect.get(window, '__audio') as { bursts: number[][] }).bursts.map((b) => b[0]));
const first = (cue: Cue) => (CUES[cue].voices.find((v) => 'f' in v) as { f: number }).f;

test.beforeEach(async ({ page, app }) => {
  await stubAudio(page);
  await app.seedSample();
  expect(await heard(page)).toEqual([first('milestone')]); // the onboarding finish chimes
  await page.evaluate(() => ((Reflect.get(window, '__audio') as { bursts: number[][] }).bursts.length = 0));
});

test('Sounds: on by default, the sample plays, and the choice survives a reload', async ({ page, app, t }) => {
  await app.go('settings');
  const toggle = page.getByRole('switch', { name: t('settings.sound.toggle') });
  await expect(toggle).toBeChecked();
  // Every cue has its own play button; presses are never rate limited.
  for (const cue of CUE_NAMES) await page.getByRole('button', { name: t('settings.sound.play', { name: t(`settings.sound.cues.${cue}.title`) }) }).click();
  await page.getByRole('button', { name: t('settings.sound.play', { name: t('settings.sound.cues.lesson.title') }) }).click();
  await expect.poll(() => heard(page)).toEqual([...CUE_NAMES.map(first), first('lesson')]);

  await toggle.uncheck();
  await expect(page.getByRole('button', { name: t('settings.sound.play', { name: t('settings.sound.cues.lesson.title') }) })).toHaveCount(0);
  await expect(page.getByRole('radiogroup', { name: t('settings.sound.volume') })).toHaveCount(0);
  await page.reload();
  await app.ready();
  await expect(page.getByRole('switch', { name: t('settings.sound.toggle') })).not.toBeChecked();

  await page.getByRole('switch', { name: t('settings.sound.toggle') }).check();
  await pickRadio(page.getByRole('radio', { name: t('settings.sound.low') }));
  await page.reload();
  await app.ready();
  await expect(page.getByRole('switch', { name: t('settings.sound.toggle') })).toBeChecked();
  await expect(page.getByRole('radio', { name: t('settings.sound.low') })).toBeChecked();
});

async function logLesson(app: Parameters<typeof openLog>[0], who: string) {
  await openLog(app);
  await pickOwner(app, who);
  await saveSheet(app);
}

test('logging a lesson chimes once; with Sounds off it stays silent', async ({ page, app, t }) => {
  await logLesson(app, 'Oliver');
  await expect(page.getByRole('status').filter({ hasText: t('ui.celebrate.lesson.title') })).toBeVisible();
  expect(await heard(page)).toEqual([first('lesson')]);

  await app.go('settings');
  await page.getByRole('switch', { name: t('settings.sound.toggle') }).uncheck();
  await app.go('today');
  await logLesson(app, 'Mia');
  await expect(lessonRow(app, 'Mia Chen').first()).toBeVisible();
  expect(await heard(page)).toEqual([first('lesson')]); // still just the first one
});
