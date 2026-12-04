/** A character is one index per layer (into the tables in `parts.tsx`). Stored as compact JSON. */
export interface AvatarSpec {
  bg: number; // background color
  pattern: number; // background pattern
  skin: number;
  face: number; // face shape
  hair: number; // hair style
  hairColor: number;
  eyes: number; // expression (eyes + mouth)
  glasses: number; // 0 = none
  outfit: number;
  outfitColor: number;
  accessory: number; // 0 = none
  accessoryColor: number;
}

export type AvatarKey = keyof AvatarSpec;

/** Number of options per layer; `parts.tsx` must have a matching table (checked by a test). */
export const COUNTS: Record<AvatarKey, number> = {
  bg: 10,
  pattern: 5,
  skin: 8,
  face: 4,
  hair: 12,
  hairColor: 12,
  eyes: 8,
  glasses: 5,
  outfit: 7,
  outfitColor: 10,
  accessory: 8,
  accessoryColor: 10,
};

const KEYS = Object.keys(COUNTS) as AvatarKey[];

export const DEFAULT_AVATAR: AvatarSpec = Object.fromEntries(KEYS.map((k) => [k, 0])) as unknown as AvatarSpec;

/** Always-valid spec from loose JSON; missing/invalid fields fall back to 0. Null for non-object input. */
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

export const serializeAvatar = (spec: AvatarSpec) => JSON.stringify(spec);

type Rng = () => number;

/** Glasses and accessories are optional flourishes: index 0 (none) is picked often. */
const OPTIONAL: Partial<Record<AvatarKey, number>> = { glasses: 0.55, accessory: 0.45 };

export function randomAvatar(rng: Rng = Math.random): AvatarSpec {
  const spec = { ...DEFAULT_AVATAR };
  for (const k of KEYS) {
    const none = OPTIONAL[k];
    spec[k] = none !== undefined && rng() < none ? 0 : none !== undefined ? 1 + Math.floor(rng() * (COUNTS[k] - 1)) : Math.floor(rng() * COUNTS[k]);
  }
  return spec;
}

export const randomAvatarJson = () => serializeAvatar(randomAvatar());

/** FNV-1a hash → mulberry32 stream: the same seed always yields the same character. */
export function avatarFromSeed(seed: string): AvatarSpec {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i++) h = Math.imul(h ^ seed.charCodeAt(i), 16777619);
  let a = h >>> 0;
  return randomAvatar(() => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  });
}

/** Parsed character, or the deterministic one for `seed` when there is none. */
export const resolveAvatar = (json: string | null | undefined, seed: string) => parseAvatar(json) ?? avatarFromSeed(seed);
