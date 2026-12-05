/**
 * A character is one index per layer (into the tables in `parts.tsx`). Stored as compact JSON.
 * Index 0 of every field built after the first release reproduces the first-release look, so older specs render unchanged.
 */
export interface AvatarSpec {
  // first release
  bg: number; // background color
  pattern: number; // background pattern
  skin: number;
  face: number; // face shape
  hair: number; // hair style
  hairColor: number;
  eyes: number; // expression (brows + eyes + mouth)
  glasses: number; // 0 = none
  outfit: number;
  outfitColor: number;
  accessory: number; // 0 = none
  accessoryColor: number;
  // added later; each defaults to 0
  bgShape: number; // 0 = flat
  eyeShape: number; // 0 = as the expression draws it
  eyeColor: number; // 0 = ink
  lashes: number; // 0 = none
  brows: number; // 0 = as the expression draws them, 1 = none
  nose: number; // 0 = none
  mouth: number; // 0 = as the expression draws it
  lips: number; // 0 = natural
  blush: number; // 0 = the original soft blush, 1 = none
  freckles: number; // 0 = none
  marks: number; // 0 = none
  ears: number;
  facialHair: number; // 0 = none
  headwear: number; // 0 = none
  headwearColor: number;
  earrings: number; // 0 = none
  neckwear: number; // 0 = none
  neckwearColor: number;
  glassesColor: number; // 0 = the style's own
  outfitPattern: number; // 0 = plain
}

export type AvatarKey = keyof AvatarSpec;

/** Number of options per layer; `parts.tsx` must have a matching table (checked by a test). */
export const COUNTS: Record<AvatarKey, number> = {
  bg: 20,
  pattern: 12,
  skin: 16,
  face: 10,
  hair: 34,
  hairColor: 24,
  eyes: 14,
  glasses: 13,
  outfit: 14,
  outfitColor: 20,
  accessory: 14,
  accessoryColor: 20,
  bgShape: 9,
  eyeShape: 12,
  eyeColor: 10,
  lashes: 5,
  brows: 9,
  nose: 8,
  mouth: 13,
  lips: 8,
  blush: 5,
  freckles: 4,
  marks: 10,
  ears: 4,
  facialHair: 11,
  headwear: 19,
  headwearColor: 20,
  earrings: 9,
  neckwear: 9,
  neckwearColor: 20,
  glassesColor: 11,
  outfitPattern: 8,
};

/** Option counts of the first release, in its key order: seeded characters keep drawing from exactly these. */
const FIRST_RELEASE: Partial<Record<AvatarKey, number>> = { bg: 10, pattern: 5, skin: 8, face: 4, hair: 12, hairColor: 12, eyes: 8, glasses: 5, outfit: 7, outfitColor: 10, accessory: 8, accessoryColor: 10 };

const KEYS = Object.keys(COUNTS) as AvatarKey[];

export const DEFAULT_AVATAR: AvatarSpec = Object.fromEntries(KEYS.map((k) => [k, 0])) as unknown as AvatarSpec;

/** Always-valid spec from loose JSON; missing/invalid fields fall back to 0, unknown fields are ignored. Null for non-object input. */
export function parseAvatar(json: string | null | undefined): AvatarSpec | null {
  if (!json) return null;
  let raw: unknown;
  try {
    raw = JSON.parse(json);
  } catch {
    return null;
  }
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const o = raw as Record<string, unknown>;
  const spec = { ...DEFAULT_AVATAR };
  for (const k of KEYS) {
    const v = o[k];
    if (typeof v === 'number' && Number.isInteger(v) && v >= 0 && v < COUNTS[k]) spec[k] = v;
  }
  return spec;
}

/** Zero fields are left out (they parse back to 0), which keeps the stored JSON small. */
export const serializeAvatar = (spec: AvatarSpec) => JSON.stringify(Object.fromEntries(KEYS.filter((k) => spec[k]).map((k) => [k, spec[k]])));

type Rng = () => number;

/** First-release flourishes: the odds seeded characters were drawn with. */
const NONE_FIRST_RELEASE: Partial<Record<AvatarKey, number>> = { glasses: 0.55, accessory: 0.45 };

function roll(rng: Rng, counts: Partial<Record<AvatarKey, number>>, none: Partial<Record<AvatarKey, number>>): AvatarSpec {
  const spec = { ...DEFAULT_AVATAR };
  for (const k of KEYS) {
    const n = counts[k];
    if (n === undefined) continue;
    const skip = none[k];
    spec[k] = skip !== undefined && rng() < skip ? 0 : skip !== undefined ? 1 + Math.floor(rng() * (n - 1)) : Math.floor(rng() * n);
  }
  return spec;
}

/**
 * FNV-1a hash → mulberry32 stream: the same seed always yields the same character.
 * Draws only first-release options, in first-release order, so it is the character devices already show for that seed
 * (it is the picture of a student who has no stored character); new characters come from `random.ts`.
 */
export function avatarFromSeed(seed: string): AvatarSpec {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i++) h = Math.imul(h ^ seed.charCodeAt(i), 16777619);
  let a = h >>> 0;
  return roll(
    () => {
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    },
    FIRST_RELEASE,
    NONE_FIRST_RELEASE,
  );
}

/** Parsed character, or the deterministic one for `seed` when there is none. */
export const resolveAvatar = (json: string | null | undefined, seed: string) => parseAvatar(json) ?? avatarFromSeed(seed);
