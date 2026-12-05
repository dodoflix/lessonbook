/**
 * Sensible random characters: weighted picks (natural hair and eye colours dominate, props are occasional) and a short list of
 * rules so that nothing clips or clashes. Used by Randomize (whole character or one tab's fields) and for new characters.
 * Stored specs are never touched; first-release seeded fallbacks live in `spec.ts` and stay as they were.
 */
import { HAIR_TALL, HEADWEAR_COVER, BG_COLORS, HAIR_COLORS, OUTFIT_COLORS, SKINS, lum } from './parts';
import { type AvatarKey, type AvatarSpec, COUNTS, DEFAULT_AVATAR, serializeAvatar } from './spec';

type Rng = () => number;

// ── colour helpers ──────────────────────────────────────────────────────────
const rgb = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
const dist = (a: string, b: string) => Math.hypot(...rgb(a).map((v, i) => v - rgb(b)[i]));
const lin = (c: number) => ((c /= 255) <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
/** OKLCH hue (degrees) of a #rrggbb colour, the space the identity palette in tokens.css is defined in. */
function hueOf(hex: string) {
  const [r, g, b] = rgb(hex).map(lin);
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  const a = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s;
  const c = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s;
  return ((Math.atan2(c, a) * 180) / Math.PI + 360) % 360;
}
const hueGap = (a: number, b: number) => Math.min(Math.abs(a - b), 360 - Math.abs(a - b));
/** Hues of the identity colours (`color` 0..7 on students), keep in sync with `--id-N-bg` in tokens.css. */
const IDENTITY_HUES = [275, 208, 335, 115, 248, 295, 228, 318];
const BG_HUES = BG_COLORS.map(hueOf);
const OUTFIT_HUES = OUTFIT_COLORS.map(hueOf);

// ── weights ─────────────────────────────────────────────────────────────────
const table = (n: number, entries: Record<number, number>) => Array.from({ length: n }, (_, i) => entries[i] ?? 0);
const WEIGHTS: Partial<Record<AvatarKey, number[]>> = {
  hair: table(COUNTS.hair, { 0: 3, 1: 13, 2: 11, 3: 6, 4: 5, 5: 3.5, 6: 4, 7: 0.7, 8: 5, 9: 3, 10: 8, 11: 9, 12: 5, 13: 4, 14: 4, 15: 4, 16: 3, 17: 2, 18: 3, 19: 2, 20: 4, 21: 4, 22: 4, 23: 3, 24: 4, 25: 4, 26: 5, 27: 4, 28: 4, 29: 1.5, 30: 1.5, 31: 3, 32: 3, 33: 2 }),
  eyes: table(COUNTS.eyes, { 0: 22, 1: 14, 2: 20, 3: 5, 4: 3, 5: 8, 6: 6, 7: 2, 8: 2, 9: 1, 10: 7, 11: 5, 12: 1, 13: 3 }),
  eyeShape: table(COUNTS.eyeShape, { 0: 62, 1: 6, 2: 6, 3: 4, 4: 3, 5: 5, 6: 3, 7: 3, 8: 3, 9: 0.4, 10: 0.4, 11: 1.5 }),
  eyeColor: table(COUNTS.eyeColor, { 0: 40, 1: 26, 2: 8, 3: 6, 4: 9, 5: 3, 6: 3, 7: 0.5, 8: 0.4, 9: 4 }),
  nose: table(COUNTS.nose, { 0: 35, 1: 14, 2: 14, 3: 8, 4: 5, 5: 8, 6: 4, 7: 6 }),
  mouth: table(COUNTS.mouth, { 0: 65, 1: 8, 2: 6, 3: 5, 4: 3, 5: 0.5, 6: 3, 7: 0.5, 8: 0.5, 9: 0.5, 10: 0.5, 11: 1.5, 12: 0.5 }),
  lips: table(COUNTS.lips, { 0: 70, 1: 10, 2: 6, 3: 8, 4: 6, 5: 5, 6: 0.5, 7: 0.5 }),
  blush: table(COUNTS.blush, { 0: 55, 1: 15, 2: 8, 3: 0.5, 4: 6 }),
  freckles: table(COUNTS.freckles, { 0: 78, 1: 12, 2: 6, 3: 4 }),
  marks: table(COUNTS.marks, { 0: 88, 1: 4, 2: 3.6, 3: 0.8, 4: 1, 9: 0.8 }),
  ears: table(COUNTS.ears, { 0: 80, 1: 8, 2: 8, 3: 1 }),
  lashes: table(COUNTS.lashes, { 0: 65, 1: 14, 2: 12, 3: 5, 4: 4 }),
  facialHair: table(COUNTS.facialHair, { 1: 20, 2: 12, 3: 3, 4: 3, 5: 12, 6: 22, 7: 15, 8: 2, 9: 3, 10: 8 }),
  outfit: table(COUNTS.outfit, { 0: 18, 1: 10, 2: 6, 3: 8, 4: 7, 5: 4, 6: 6, 7: 9, 8: 9, 9: 8, 10: 6, 11: 6, 12: 3, 13: 1.5 }),
  outfitPattern: table(COUNTS.outfitPattern, { 0: 65, 1: 8, 2: 3, 3: 5, 4: 5, 5: 0.5, 6: 0.5, 7: 1.5 }),
  neckwear: table(COUNTS.neckwear, { 1: 14, 2: 8, 3: 10, 4: 14, 5: 10, 6: 14, 7: 6, 8: 3 }),
  headwear: table(COUNTS.headwear, { 1: 14, 2: 6, 3: 10, 4: 8, 5: 4, 6: 8, 7: 6, 8: 1, 9: 2, 10: 0.5, 11: 0.5, 12: 0.5, 13: 12, 14: 6, 15: 4, 16: 5, 17: 3, 18: 3 }),
  accessory: table(COUNTS.accessory, { 1: 8, 2: 10, 3: 7, 5: 12, 6: 4, 7: 6, 8: 5, 9: 1.5, 10: 7, 11: 3, 12: 4, 13: 0.8 }),
  glasses: table(COUNTS.glasses, { 1: 16, 2: 16, 4: 8, 5: 8, 6: 12, 7: 8, 11: 1, 12: 6 }), // no sunglasses or novelty shades
  glassesColor: table(COUNTS.glassesColor, { 0: 60, 1: 12, 2: 8, 3: 6, 4: 4, 5: 1, 6: 1, 7: 1, 8: 1, 9: 1 }),
  earrings: table(COUNTS.earrings, { 1: 14, 2: 14, 3: 12, 4: 10, 5: 8, 6: 12, 7: 1.5, 8: 1.5 }),
  pattern: table(COUNTS.pattern, { 0: 45, 1: 12, 2: 10, 3: 6, 4: 3, 5: 6, 6: 5, 7: 2, 8: 3, 9: 4, 10: 3, 11: 4 }),
  bgShape: table(COUNTS.bgShape, { 0: 70, 1: 4, 2: 5, 3: 6, 4: 3, 5: 5, 6: 4, 7: 2, 8: 4 }),
};
const NATURAL_HAIR = table(COUNTS.hairColor, { 12: 22, 0: 14, 1: 16, 13: 12, 2: 12, 3: 8, 14: 4, 4: 5, 15: 3, 5: 3, 16: 3, 6: 2, 17: 1.5, 11: 0.5 });
const SCARF = table(COUNTS.hairColor, { 12: 6, 13: 5, 17: 4, 11: 4, 18: 5, 7: 3, 8: 3, 9: 3, 10: 3, 20: 2, 22: 4, 23: 3, 0: 2, 5: 1 });
const FUN_HAIR = new Set([7, 8, 9, 10, 19, 20, 21, 22, 23]);
/** Chance of a fun hair colour on a new character. */
const FUN_HAIR_RATE = 0.07;
/** Chance of each optional prop on a new character; Shuffle on a tab asks for it more eagerly. */
const PRESENCE: Partial<Record<AvatarKey, number>> = { glasses: 0.25, headwear: 0.12, earrings: 0.15, neckwear: 0.14, accessory: 0.1, facialHair: 0.25 };
const EAGER = 0.65;

const NEUTRAL_OUTFIT = new Set([6, 7, 17, 18, 19]);
/** Clothing colours: neutrals always fit; chromatic ones weigh by distance from the identity hue (analogous, then soft complement). Lime is left out as too loud. */
function colorWeights(hue: number, calm: boolean) {
  return OUTFIT_COLORS.map((_, i) => {
    if (i === 11) return 0;
    if (NEUTRAL_OUTFIT.has(i)) return 6;
    if (calm) return 0;
    const d = hueGap(OUTFIT_HUES[i], hue);
    return d < 55 ? 5 : d > 125 ? 2.5 : 0.8;
  });
}

// ── rules ───────────────────────────────────────────────────────────────────
const HIJAB_HAIR = new Set([5, 32]);
/** Styles that read as masculine-leaning: the only ones that get facial hair. */
const MASC_HAIR = new Set([0, 1, 3, 4, 8, 12, 13, 14, 21, 22, 23, 29, 30, 31, 33]);
const CLIPS = new Set([2, 6, 7, 10, 11, 12]);
const NECKWEAR_ON: Record<number, number[]> = { 1: [6, 8, 9, 10, 11], 2: [6, 8, 9], 3: [0, 6, 7, 10, 11], 4: [0, 4, 7, 12], 5: [0, 4, 7, 11, 12], 6: [0, 3, 6, 8, 9, 11], 7: [0, 7, 12], 8: [0, 1, 10] };

const fun = (s: AvatarSpec) => FUN_HAIR.has(s.hairColor) && !HIJAB_HAIR.has(s.hair);
/** Eye-catching elements; a character gets at most one. */
const loud = (s: AvatarSpec) =>
  [fun(s), s.eyeColor === 7 || s.eyeColor === 8, s.lips === 6 || s.lips === 7, s.eyeShape === 9 || s.eyeShape === 10, s.eyes === 12, [3, 8, 9, 10].includes(s.glasses), s.glassesColor >= 5 && s.glassesColor <= 9, [10, 11, 12].includes(s.headwear), s.accessory === 9 || s.accessory === 13, s.outfitPattern === 5 || s.outfitPattern === 6, [5, 6, 7, 8].includes(s.marks), s.blush === 3, s.ears === 3, s.hair === 7].filter(Boolean).length;
const props = (s: AvatarSpec) => [s.glasses, s.headwear, s.accessory, s.earrings, s.neckwear].filter(Boolean).length;
/** Hair counts as visible until a hat that covers it is chosen. */
const hairShows = (s: AvatarSpec, pending: ReadonlySet<AvatarKey>) => s.hair > 0 && (pending.has('headwear') || HEADWEAR_COVER[s.headwear] !== 'all');

/** True when the character has no clipping or clashing combination. Rules about colours skip fields in `pending` (not decided yet). */
function sensible(s: AvatarSpec, pending: ReadonlySet<AvatarKey>): boolean {
  const settled = (...keys: AvatarKey[]) => keys.every((k) => !pending.has(k));
  const cover = HEADWEAR_COVER[s.headwear];
  const hijab = HIJAB_HAIR.has(s.hair);
  const tall = HAIR_TALL.has(s.hair);
  if (loud(s) > 1 || props(s) > 2) return false;
  if (fun(s) && (s.headwear > 0 || s.accessory > 0)) return false;
  if (s.headwear > 0 && (hijab || (cover === 'top' && tall) || (s.accessory !== 0 && s.accessory !== 5))) return false;
  if (cover === 'all' && (s.earrings > 0 || s.neckwear > 0)) return false;
  if (s.headwear === 18 && s.earrings > 0) return false;
  if (CLIPS.has(s.accessory) && (s.hair === 0 || hijab)) return false;
  if ([1, 3, 8, 9].includes(s.accessory) && (tall || hijab)) return false;
  if (s.accessory === 5 && hijab) return false;
  if ((s.accessory === 1 || s.accessory === 8) && (s.earrings > 0 || s.neckwear === 8)) return false;
  if (s.accessory === 4 && s.earrings > 0) return false;
  if (hijab && (s.facialHair > 0 || s.neckwear > 0)) return false;
  if (s.facialHair > 0 && (!MASC_HAIR.has(s.hair) || s.lashes > 0 || s.lips > 0 || s.face === 7 || s.blush === 2 || s.blush === 3)) return false;
  if (s.facialHair === 8 && s.neckwear > 0) return false;
  if (s.neckwear > 0 && !NECKWEAR_ON[s.neckwear].includes(s.outfit)) return false;
  if (s.bgShape > 0 && s.pattern > 0) return false;
  const skin = SKINS[s.skin];
  const hair = HAIR_COLORS[s.hairColor];
  const outfit = OUTFIT_COLORS[s.outfitColor];
  const bg = BG_COLORS[s.bg];
  if (settled('hair', 'hairColor', 'skin') && hairShows(s, pending) && dist(hair, skin) < 70) return false;
  if (settled('outfitColor', 'skin') && (dist(outfit, skin) < 80 || Math.abs(lum(outfit) - lum(skin)) < 0.15)) return false;
  if (settled('outfitColor', 'hair', 'hairColor') && hairShows(s, pending) && dist(outfit, hair) < 60) return false;
  if (settled('neckwearColor', 'outfitColor') && s.neckwear > 0 && dist(OUTFIT_COLORS[s.neckwearColor], outfit) < 90) return false;
  if (settled('headwearColor', 'skin') && s.headwear > 0 && dist(OUTFIT_COLORS[s.headwearColor], skin) < 60) return false;
  if (settled('accessoryColor', 'hairColor') && CLIPS.has(s.accessory) && dist(OUTFIT_COLORS[s.accessoryColor], hair) < 70) return false;
  if (settled('bg', 'outfitColor', 'hairColor', 'skin') && (dist(bg, outfit) < 50 || dist(bg, hair) < 50 || dist(bg, skin) < 40)) return false;
  return true;
}

// ── generator ───────────────────────────────────────────────────────────────
interface Ctx {
  rng: Rng;
  spec: AvatarSpec;
  hue: number;
  eager: boolean;
  identity: boolean;
}
const pick = (rng: Rng, w: readonly number[]) => {
  let r = rng() * w.reduce((a, b) => a + b, 0);
  for (let i = 0; i < w.length; i++) if ((r -= w[i]) < 0) return i;
  return w.findLastIndex((x) => x > 0);
};
/** An optional prop: absent with the given odds, otherwise one of its weighted styles. */
const prop = (c: Ctx, key: AvatarKey, allowed = true) => {
  const p = PRESENCE[key] ?? 0;
  return allowed && c.rng() < (c.eager ? Math.max(p, EAGER) : p) ? pick(c.rng, WEIGHTS[key]!) : 0;
};
const weighted = (key: AvatarKey) => (c: Ctx) => pick(c.rng, WEIGHTS[key]!);
const calm = (c: Ctx) => fun(c.spec);
const palette = (c: Ctx) => pick(c.rng, colorWeights(c.hue, calm(c)));
const MOUTHY_EXPRESSIVE = new Set([4, 8, 9, 10]);
const DARK_HAIR = new Set([0, 1, 12, 18]);

const DECIDE: Partial<Record<AvatarKey, (c: Ctx) => number>> = {
  skin: (c) => Math.floor(c.rng() * COUNTS.skin),
  face: (c) => Math.floor(c.rng() * COUNTS.face),
  hair: weighted('hair'),
  hairColor: (c) => (HIJAB_HAIR.has(c.spec.hair) ? pick(c.rng, SCARF) : c.rng() < FUN_HAIR_RATE ? [...FUN_HAIR][Math.floor(c.rng() * FUN_HAIR.size)] : pick(c.rng, NATURAL_HAIR)),
  eyes: weighted('eyes'),
  eyeShape: weighted('eyeShape'),
  eyeColor: weighted('eyeColor'),
  // Brows follow the hair colour (a shade darker) unless the expression's own dark brows suit it.
  brows: (c) => {
    const s = c.spec;
    if (HIJAB_HAIR.has(s.hair) || MOUTHY_EXPRESSIVE.has(s.eyes) || (DARK_HAIR.has(s.hairColor) && c.rng() < 0.25)) return 0;
    return 1 + pick(c.rng, [2, 14, 12, 12, 3, 3, 8, 2]);
  },
  lashes: (c) => (c.spec.facialHair ? 0 : pick(c.rng, WEIGHTS.lashes!)),
  nose: weighted('nose'),
  mouth: weighted('mouth'),
  lips: (c) => (c.spec.facialHair ? 0 : pick(c.rng, WEIGHTS.lips!)),
  blush: weighted('blush'),
  freckles: weighted('freckles'),
  marks: weighted('marks'),
  ears: weighted('ears'),
  facialHair: (c) => prop(c, 'facialHair', MASC_HAIR.has(c.spec.hair)),
  outfit: weighted('outfit'),
  outfitColor: palette,
  outfitPattern: weighted('outfitPattern'),
  neckwear: (c) => prop(c, 'neckwear'),
  neckwearColor: (c) => (c.spec.neckwear ? palette(c) : 0),
  headwear: (c) => prop(c, 'headwear'),
  headwearColor: (c) => (c.spec.headwear ? palette(c) : 0),
  accessory: (c) => prop(c, 'accessory'),
  accessoryColor: (c) => (c.spec.accessory ? palette(c) : 0),
  glasses: (c) => prop(c, 'glasses'),
  glassesColor: (c) => (c.spec.glasses ? pick(c.rng, WEIGHTS.glassesColor!) : 0),
  earrings: (c) => prop(c, 'earrings'),
  pattern: weighted('pattern'),
  bgShape: (c) => (c.spec.pattern ? 0 : pick(c.rng, WEIGHTS.bgShape!)),
  // The background is the identity tint when there is one; otherwise any soft colour, a dark one only now and then.
  bg: (c) => {
    const light = BG_COLORS.map((_, i) => (i >= 17 ? (c.identity ? 0 : 0.15) : c.identity ? Math.exp(-((hueGap(BG_HUES[i], c.hue) / 25) ** 2)) + 0.02 : 1));
    return pick(c.rng, light);
  },
};
/** Dependency order: what a choice depends on is decided first. */
const ORDER: AvatarKey[] = ['skin', 'face', 'hair', 'hairColor', 'facialHair', 'eyes', 'eyeShape', 'eyeColor', 'brows', 'lashes', 'nose', 'mouth', 'lips', 'blush', 'freckles', 'marks', 'ears', 'outfit', 'outfitColor', 'outfitPattern', 'neckwear', 'neckwearColor', 'headwear', 'headwearColor', 'accessory', 'accessoryColor', 'glasses', 'glassesColor', 'earrings', 'pattern', 'bgShape', 'bg'];
const NONE_OK = new Set<AvatarKey>(['facialHair', 'neckwear', 'headwear', 'accessory', 'glasses', 'earrings', 'lashes', 'marks', 'outfitPattern', 'bgShape', 'pattern', 'lips', 'eyeShape', 'mouth', 'freckles', 'nose', 'ears', 'blush']);

/** Re-rolls `keys` of `base` in place, keeping every other field and the rules intact. */
function reroll(base: AvatarSpec, keys: readonly AvatarKey[], rng: Rng, identity: number | undefined, eager: boolean): AvatarSpec {
  const spec = { ...base };
  const wanted = new Set(keys);
  const pending = new Set(keys);
  const c: Ctx = { rng, spec, eager, identity: identity !== undefined, hue: identity !== undefined ? IDENTITY_HUES[((identity % 8) + 8) % 8] : Math.floor(rng() * 360) };
  for (const key of ORDER) {
    if (!wanted.has(key)) continue;
    pending.delete(key);
    const decide = DECIDE[key]!;
    const first = decide(c);
    spec[key] = first;
    if (sensible(spec, pending)) continue;
    let found = false;
    for (let i = 0; i < 24 && !found; i++) {
      spec[key] = decide(c);
      found = sensible(spec, pending);
    }
    // Last resort: the first option that passes, else "none" for flourishes (and the pick itself for the rest).
    for (let i = 0; i < COUNTS[key] && !found; i++) {
      spec[key] = i;
      found = sensible(spec, pending);
    }
    if (!found) spec[key] = NONE_OK.has(key) ? 0 : first;
  }
  return spec;
}

/**
 * A new character. `identity` is the student's colour index (0..7): the background takes its tint and the clothes a harmonious colour.
 * Deterministic for a given `rng`.
 */
export const randomAvatar = (rng: Rng = Math.random, identity?: number) => reroll({ ...DEFAULT_AVATAR }, ORDER, rng, identity, false);
export const randomAvatarJson = (identity?: number) => serializeAvatar(randomAvatar(Math.random, identity));
/** Shuffle for one tab: only `keys` change; props show up more readily because that is what was asked for. */
export const shuffleKeys = (spec: AvatarSpec, keys: readonly AvatarKey[], identity?: number, rng: Rng = Math.random) => reroll(spec, keys, rng, identity, true);
