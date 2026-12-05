import { createHash } from 'node:crypto';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

import { Character } from '../Character';
import { type AvatarSpec, DEFAULT_AVATAR, avatarFromSeed, parseAvatar } from '../spec';

/** Option counts of the first release. Those indices are stored on disk and in Drive, so they must keep their meaning. */
const FIRST_RELEASE: Partial<Record<keyof AvatarSpec, number>> = {
  bg: 10, pattern: 5, skin: 8, face: 4, hair: 12, hairColor: 12, eyes: 8, glasses: 5, outfit: 7, outfitColor: 10, accessory: 8, accessoryColor: 10,
};
const svg = (spec: AvatarSpec) => renderToStaticMarkup(createElement(Character, { spec, size: 40 }));
const sha = (s: string) => createHash('sha256').update(s).digest('hex').slice(0, 16);

test('first-release characters render pixel for pixel as before', () => {
  const markup: string[] = [];
  for (const [k, n] of Object.entries(FIRST_RELEASE)) for (let i = 0; i < n!; i++) markup.push(svg({ ...DEFAULT_AVATAR, [k]: i }));
  for (let i = 0; i < 150; i++) markup.push(svg(avatarFromSeed(`seed-${i}`)));
  expect(sha(markup.join('\n'))).toBe('c0ffa4ee5f804bdb');
});

test('seeded characters are the ones first-release devices show', () => {
  const seeded = avatarFromSeed('student-1');
  const old = JSON.stringify(Object.fromEntries(Object.keys(FIRST_RELEASE).map((k) => [k, seeded[k as keyof AvatarSpec]])));
  expect(old).toBe('{"bg":5,"pattern":0,"skin":7,"face":2,"hair":1,"hairColor":7,"eyes":3,"glasses":1,"outfit":5,"outfitColor":0,"accessory":2,"accessoryColor":4}');
  expect(Object.keys(DEFAULT_AVATAR).filter((k) => !(k in FIRST_RELEASE)).every((k) => seeded[k as keyof AvatarSpec] === 0)).toBe(true);
  expect(parseAvatar('{"bg":3,"hair":5,"eyes":2}')).toEqual({ ...DEFAULT_AVATAR, bg: 3, hair: 5, eyes: 2 });
});
