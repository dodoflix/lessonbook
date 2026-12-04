import { memo } from 'react';

import {
  ACCESSORIES,
  BG_COLORS,
  EXPRESSIONS,
  FACES,
  GLASSES,
  HAIRS,
  HAIR_COLORS,
  OUTFITS,
  OUTFIT_COLORS,
  PATTERNS,
  SKINS,
  shade,
} from './parts';
import type { AvatarSpec } from './spec';

/** Crops used by creator thumbnails; `full` is the whole portrait. */
const VIEWBOX = { full: '0 0 100 100', hair: '12 6 76 76', face: '22 20 56 56', body: '25 50 50 50' } as const;
export type CharacterView = keyof typeof VIEWBOX;

/** The character as SVG; square, scales crisply from 28px to 160px+. Clip to a circle in the parent. */
export const Character = memo(function Character({ spec, size, view = 'full' }: { spec: AvatarSpec; size: number; view?: CharacterView }) {
  const skin = SKINS[spec.skin];
  const skinShade = shade(skin, 0.9);
  const hair = HAIR_COLORS[spec.hairColor];
  const hairShade = shade(hair, 0.78);
  const outfit = OUTFIT_COLORS[spec.outfitColor];
  const acc = OUTFIT_COLORS[spec.accessoryColor];
  const style = HAIRS[spec.hair];
  return (
    <svg width={size} height={size} viewBox={VIEWBOX[view]}>
      <rect width={100} height={100} fill={BG_COLORS[spec.bg]} />
      {PATTERNS[spec.pattern]}
      {style.back?.(hair, hairShade)}
      <rect x={43} y={56} width={14} height={32} fill={skin} />
      <path d="M43 58H57V68Q50 73 43 68Z" fill={skinShade} />
      {OUTFITS[spec.outfit](outfit, shade(outfit, 0.8))}
      <circle cx={30.5} cy={48} r={4.4} fill={skin} />
      <circle cx={69.5} cy={48} r={4.4} fill={skin} />
      <path d={FACES[spec.face]} fill={skin} />
      <ellipse cx={36.5} cy={53} rx={4} ry={2.6} fill="#FF6F8E" fillOpacity={0.3} />
      <ellipse cx={63.5} cy={53} rx={4} ry={2.6} fill="#FF6F8E" fillOpacity={0.3} />
      {EXPRESSIONS[spec.eyes]}
      {style.front?.(hair, hairShade)}
      {GLASSES[spec.glasses]}
      {ACCESSORIES[spec.accessory](acc, shade(acc, 0.78))}
    </svg>
  );
});
