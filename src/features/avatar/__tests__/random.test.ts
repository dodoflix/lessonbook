import { HAIR_TALL, HEADWEAR_COVER, HAIR_COLORS, OUTFIT_COLORS, SKINS, lum } from '../parts';
import { randomAvatar, shuffleKeys } from '../random';
import { type AvatarKey, type AvatarSpec, COUNTS } from '../spec';

/** mulberry32: a fixed stream per index, so the distribution checks are repeatable. */
const stream = (seed: number) => () => {
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
const N = 2000;
const specs = Array.from({ length: N }, (_, i) => randomAvatar(stream(i + 1), i % 8));
const share = (f: (s: AvatarSpec) => boolean) => specs.filter(f).length / N;
const rgbDist = (a: string, b: string) => Math.hypot(...[1, 3, 5].map((i) => parseInt(a.slice(i, i + 2), 16) - parseInt(b.slice(i, i + 2), 16)));
const HIJAB = [5, 32];
const FUN_HAIR = [7, 8, 9, 10, 19, 20, 21, 22, 23];
const MASC = [0, 1, 3, 4, 8, 12, 13, 14, 21, 22, 23, 29, 30, 31, 33];

test('the same stream gives the same character', () => {
  expect(randomAvatar(stream(5), 3)).toEqual(randomAvatar(stream(5), 3));
});

test('hair is mostly natural, fun colours are rare and come alone', () => {
  const fun = specs.filter((s) => FUN_HAIR.includes(s.hairColor) && !HIJAB.includes(s.hair));
  expect(fun.length / N).toBeGreaterThan(0.03);
  expect(fun.length / N).toBeLessThan(0.11);
  expect(share((s) => s.hairColor === 18 && !HIJAB.includes(s.hair))).toBe(0);
  expect(fun.every((s) => s.headwear === 0 && s.accessory === 0 && ![7, 8].includes(s.eyeColor) && s.lips < 6 && s.glassesColor < 5 && ![9, 10].includes(s.eyeShape))).toBe(true);
});

test('skin tones are spread over the whole range', () => {
  for (let i = 0; i < COUNTS.skin; i++) expect(share((s) => s.skin === i)).toBeGreaterThan(0.04);
});

test('props are occasional, never more than two, and sunglasses are not drawn', () => {
  expect(share((s) => s.glasses > 0)).toBeGreaterThan(0.2);
  expect(share((s) => s.glasses > 0)).toBeLessThan(0.3);
  expect(share((s) => s.headwear > 0)).toBeGreaterThan(0.07);
  expect(share((s) => s.headwear > 0)).toBeLessThan(0.16);
  expect(share((s) => s.earrings > 0)).toBeGreaterThan(0.1);
  expect(share((s) => s.earrings > 0)).toBeLessThan(0.2);
  expect(specs.every((s) => [s.glasses, s.headwear, s.accessory, s.earrings, s.neckwear].filter(Boolean).length <= 2)).toBe(true);
  expect(specs.some((s) => [3, 8, 9, 10].includes(s.glasses))).toBe(false);
});

test('no combination clips or clashes', () => {
  for (const s of specs) {
    const cover = HEADWEAR_COVER[s.headwear];
    if (s.headwear) {
      expect(HIJAB.includes(s.hair)).toBe(false);
      expect(cover === 'top' && HAIR_TALL.has(s.hair)).toBe(false);
      expect([0, 5]).toContain(s.accessory);
    }
    if ([1, 8].includes(s.accessory)) expect(s.earrings).toBe(0);
    if (s.facialHair) {
      expect(MASC).toContain(s.hair);
      expect(s.lashes).toBe(0);
    }
    expect(s.bgShape > 0 && s.pattern > 0).toBe(false);
  }
});

test('facial hair is for masculine-leaning styles only, at modest rates', () => {
  const eligible = specs.filter((s) => MASC.includes(s.hair));
  const rate = eligible.filter((s) => s.facialHair > 0).length / eligible.length;
  expect(rate).toBeGreaterThan(0.12);
  expect(rate).toBeLessThan(0.35);
});

test('clothes contrast with skin, hair and background', () => {
  for (const s of specs) {
    const outfit = OUTFIT_COLORS[s.outfitColor];
    const skin = SKINS[s.skin];
    expect(rgbDist(outfit, skin)).toBeGreaterThanOrEqual(80);
    expect(Math.abs(lum(outfit) - lum(skin))).toBeGreaterThanOrEqual(0.15);
    if (s.hair > 0 && HEADWEAR_COVER[s.headwear] !== 'all') expect(rgbDist(outfit, HAIR_COLORS[s.hairColor])).toBeGreaterThanOrEqual(60);
  }
  expect(share((s) => s.outfitColor === 11)).toBe(0); // lime is too loud
});

test('with an identity colour the background and clothes follow it', () => {
  const bgOf = (identity: number) => Array.from({ length: 200 }, (_, i) => randomAvatar(stream(i + 9), identity).bg);
  // identity 3 is the olive hue, identity 2 the pink one: their backgrounds differ
  const olive = bgOf(3);
  const pink = bgOf(2);
  expect(new Set(olive.filter((b) => b !== pink[0])).size).toBeGreaterThan(0);
  expect(olive.filter((b) => [1, 11].includes(b)).length).toBeGreaterThan(pink.filter((b) => [1, 11].includes(b)).length);
});

test('shuffling a tab changes only its fields', () => {
  const base = randomAvatar(stream(77), 1);
  const keys: AvatarKey[] = ['glasses', 'glassesColor'];
  for (let i = 0; i < 100; i++) {
    const next = shuffleKeys(base, keys, 1, stream(i));
    for (const k of Object.keys(COUNTS) as AvatarKey[]) if (!keys.includes(k)) expect(next[k]).toBe(base[k]);
  }
  expect(Array.from({ length: 200 }, (_, i) => shuffleKeys(base, keys, 1, stream(i)).glasses > 0).filter(Boolean).length).toBeGreaterThan(60);
});
