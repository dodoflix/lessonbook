import {
  ACCESSORIES, BG_COLORS, BG_SHAPES, BLUSH, BROWS, EARRINGS, EARS, EXPRESSIONS, EYES, EYE_COLORS, FACES, FACIAL_HAIR, FRECKLES, GLASSES, GLASS_COLORS, HAIRS, HAIR_COLORS, HEADWEAR, HEADWEAR_COVER,
  LASHES, LIP_COLORS, MARKS, MOUTHS, NECKWEAR, NOSES, OUTFITS, OUTFIT_COLORS, OUTFIT_PATTERNS, PATTERNS, SKINS,
} from '../parts';
import { randomAvatar, randomAvatarJson } from '../random';
import { type AvatarSpec, COUNTS, DEFAULT_AVATAR, avatarFromSeed, parseAvatar, serializeAvatar } from '../spec';

const TABLES: Record<keyof AvatarSpec, number> = {
  bg: BG_COLORS.length,
  pattern: PATTERNS.length,
  skin: SKINS.length,
  face: FACES.length,
  hair: HAIRS.length,
  hairColor: HAIR_COLORS.length,
  eyes: EXPRESSIONS.length,
  glasses: GLASSES.length,
  outfit: OUTFITS.length,
  outfitColor: OUTFIT_COLORS.length,
  accessory: ACCESSORIES.length,
  accessoryColor: OUTFIT_COLORS.length,
  bgShape: BG_SHAPES.length,
  eyeShape: EYES.length,
  eyeColor: EYE_COLORS.length,
  lashes: LASHES.length,
  brows: BROWS.length,
  nose: NOSES.length,
  mouth: MOUTHS.length,
  lips: LIP_COLORS.length,
  blush: BLUSH.length,
  freckles: FRECKLES.length,
  marks: MARKS.length,
  ears: EARS.length,
  facialHair: FACIAL_HAIR.length,
  headwear: HEADWEAR.length,
  headwearColor: OUTFIT_COLORS.length,
  earrings: EARRINGS.length,
  neckwear: NECKWEAR.length,
  neckwearColor: OUTFIT_COLORS.length,
  glassesColor: GLASS_COLORS.length,
  outfitPattern: OUTFIT_PATTERNS.length,
};

const valid = (s: AvatarSpec) => (Object.keys(COUNTS) as (keyof AvatarSpec)[]).every((k) => Number.isInteger(s[k]) && s[k] >= 0 && s[k] < TABLES[k]);

test('every spec field has a matching parts table', () => {
  expect(TABLES).toEqual(COUNTS);
});

test('hats say what they do to the hair', () => {
  expect(HEADWEAR_COVER).toHaveLength(HEADWEAR.length);
});

test('random specs only reference existing parts and vary', () => {
  const specs = Array.from({ length: 300 }, () => randomAvatar());
  expect(specs.every(valid)).toBe(true);
  expect(new Set(specs.map(serializeAvatar)).size).toBeGreaterThan(290);
  expect(valid(parseAvatar(randomAvatarJson())!)).toBe(true);
});

test('avatarFromSeed is deterministic and spreads seeds', () => {
  expect(avatarFromSeed('student-1')).toEqual(avatarFromSeed('student-1'));
  const specs = Array.from({ length: 50 }, (_, i) => avatarFromSeed(`id-${i}`));
  expect(specs.every(valid)).toBe(true);
  expect(new Set(specs.map(serializeAvatar)).size).toBe(50);
});

test('serialize/parse round-trips', () => {
  const s = avatarFromSeed('x');
  expect(parseAvatar(serializeAvatar(s))).toEqual(s);
});

test('parseAvatar tolerates garbage, old and partial JSON', () => {
  for (const bad of [null, undefined, '', 'nope', '{', '42', '[1,2]', 'null', '"str"']) expect(parseAvatar(bad)).toBeNull();
  const partial = parseAvatar('{"hair":3,"skin":999,"eyes":-1,"bg":"red","extra":1}')!;
  expect(valid(partial)).toBe(true);
  expect(partial.hair).toBe(3);
  expect(partial.skin).toBe(0);
  expect(valid(parseAvatar('{}')!)).toBe(true);
});

test('serialize leaves out zero fields and parse restores them', () => {
  expect(serializeAvatar(DEFAULT_AVATAR)).toBe('{}');
  expect(serializeAvatar({ ...DEFAULT_AVATAR, hair: 5, headwear: 7 })).toBe('{"hair":5,"headwear":7}');
  expect(parseAvatar('{"hair":5,"headwear":7}')).toEqual({ ...DEFAULT_AVATAR, hair: 5, headwear: 7 });
});

test('a first-release spec parses with every newer field at its first-release default', () => {
  const old = '{"bg":2,"pattern":1,"skin":3,"face":1,"hair":4,"hairColor":5,"eyes":6,"glasses":2,"outfit":3,"outfitColor":4,"accessory":5,"accessoryColor":6}';
  const spec = parseAvatar(old)!;
  expect(spec).toMatchObject({ bg: 2, hair: 4, accessoryColor: 6, headwear: 0, facialHair: 0, brows: 0, blush: 0, outfitPattern: 0 });
  expect(JSON.parse(serializeAvatar(spec))).toEqual(JSON.parse(old));
});

test('unknown future fields and future option indexes are ignored', () => {
  const spec = parseAvatar('{"hair":2,"cape":3,"headwear":99,"facialHair":-1,"mouth":1.5}')!;
  expect(spec).toEqual({ ...DEFAULT_AVATAR, hair: 2 });
});
