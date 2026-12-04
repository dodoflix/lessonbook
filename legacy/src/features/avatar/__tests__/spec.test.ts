import { ACCESSORIES, BG_COLORS, EXPRESSIONS, FACES, GLASSES, HAIRS, HAIR_COLORS, OUTFITS, OUTFIT_COLORS, PATTERNS, SKINS } from '../parts';
import { type AvatarSpec, COUNTS, avatarFromSeed, parseAvatar, randomAvatar, randomAvatarJson, serializeAvatar } from '../spec';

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
};

const valid = (s: AvatarSpec) => (Object.keys(COUNTS) as (keyof AvatarSpec)[]).every((k) => Number.isInteger(s[k]) && s[k] >= 0 && s[k] < TABLES[k]);

test('every spec field has a matching parts table', () => {
  expect(TABLES).toEqual(COUNTS);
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
