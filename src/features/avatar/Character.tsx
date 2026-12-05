import { memo, useId } from 'react';

import {
  ACCESSORIES,
  BG_COLORS,
  BG_SHAPES,
  BLUSH,
  BROWS,
  CROWN_ACCESSORIES,
  EARRINGS,
  EARS,
  EXPRESSIONS,
  EYES,
  EYE_COLORS,
  FACES,
  FACIAL_HAIR,
  FRECKLES,
  GLASSES,
  GLASS_COLORS,
  HAIR_COLORS,
  HEADWEAR,
  HEADWEAR_COVER,
  LASHES,
  LIP_COLORS,
  MARKS,
  MOUTHS,
  NECKWEAR,
  NOSES,
  OUTFITS,
  OUTFIT_COLORS,
  PATTERNS,
  SKINS,
  hairFor,
  outfitFill,
  shade,
} from './parts';
import type { AvatarSpec } from './spec';

/** Crops used by creator thumbnails; `full` is the whole portrait. */
const VIEWBOX = {
  full: '0 0 100 100',
  hair: '12 6 76 76',
  face: '22 20 56 56',
  body: '25 50 50 50',
  head: '10 0 80 80',
  eyes: '32 32 36 36',
  mouth: '34 44 32 32',
} as const;
export type CharacterView = keyof typeof VIEWBOX;

/**
 * The character as SVG; square, scales crisply from 28px to 160px+. Clip to a circle in the parent.
 * `bare` drops the background and its pattern (figure on transparent), for placing figures on a shared tint.
 * Layers, back to front: background, hair behind, neck, outfit, neckwear, ears, face, cheeks and marks, beard,
 * brows/eyes/mouth, moustache, earrings, hair in front, headwear, glasses, accessory.
 */
export const Character = memo(function Character({ spec, size, view = 'full', bare }: { spec: AvatarSpec; size: number; view?: CharacterView; bare?: boolean }) {
  const id = useId();
  const skin = SKINS[spec.skin];
  const skinShade = shade(skin, 0.9);
  const hair = HAIR_COLORS[spec.hairColor];
  const hairShade = shade(hair, 0.78);
  const outfit = OUTFIT_COLORS[spec.outfitColor];
  const acc = OUTFIT_COLORS[spec.accessoryColor];
  const neck = OUTFIT_COLORS[spec.neckwearColor];
  const hat = OUTFIT_COLORS[spec.headwearColor];
  const cover = HEADWEAR_COVER[spec.headwear];
  const style = hairFor(spec.hair, cover);
  const facial = FACIAL_HAIR[spec.facialHair];
  const expression = EXPRESSIONS[spec.eyes];
  const eyeColor = EYE_COLORS[spec.eyeColor];
  const lip = LIP_COLORS[spec.lips];
  const hatOnCrown = spec.headwear > 0 && CROWN_ACCESSORIES.has(spec.accessory);
  return (
    <svg width={size} height={size} viewBox={VIEWBOX[view]}>
      {bare ? null : (
        <>
          <rect width={100} height={100} fill={BG_COLORS[spec.bg]} />
          {BG_SHAPES[spec.bgShape](BG_COLORS[spec.bg])}
          {PATTERNS[spec.pattern]}
        </>
      )}
      {style.back?.(hair, hairShade)}
      <rect x={43} y={56} width={14} height={32} fill={skin} />
      <path d="M43 58H57V68Q50 73 43 68Z" fill={skinShade} />
      {OUTFITS[spec.outfit](outfit, shade(outfit, 0.8), outfitFill(spec.outfitPattern, `${id}o`, outfit), skin)}
      {NECKWEAR[spec.neckwear](neck, shade(neck, 0.8))}
      {EARS[spec.ears](skin, skinShade)}
      <path d={FACES[spec.face]} fill={skin} />
      {BLUSH[spec.blush]}
      {FRECKLES[spec.freckles](skin)}
      {MARKS[spec.marks](skin)}
      {NOSES[spec.nose](shade(skin, 0.78))}
      {facial.under?.(hair)}
      {spec.brows ? BROWS[spec.brows](hairShade) : expression.b}
      {spec.eyeShape ? EYES[spec.eyeShape](eyeColor) : expression.e(eyeColor)}
      {LASHES[spec.lashes]}
      {spec.mouth ? MOUTHS[spec.mouth](lip) : expression.m(lip)}
      {facial.over?.(hair)}
      {EARRINGS[spec.earrings]()}
      {style.front?.(hair, hairShade)}
      {HEADWEAR[spec.headwear](hat, shade(hat, 0.8))}
      {GLASSES[spec.glasses](spec.glassesColor ? GLASS_COLORS[spec.glassesColor] : undefined)}
      {hatOnCrown ? null : ACCESSORIES[spec.accessory](acc, shade(acc, 0.78))}
    </svg>
  );
});
