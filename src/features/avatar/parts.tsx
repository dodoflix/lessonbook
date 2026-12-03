/**
 * Character art: flat, soft shapes on a 100×100 canvas. Head centered at (50,46), shoulders from y≈74.
 * Each table is indexed by the matching AvatarSpec field; `COUNTS` in spec.ts must equal the table sizes.
 * Colors here are artwork (not UI chrome), so they live with the shapes.
 */
import type { ReactNode } from 'react';
import { Circle, Ellipse, G, Path, Rect } from 'react-native-svg';

const INK = '#2D2438';
const PINK = '#FF7A90';
const GOLD = '#FFC933';

/** Darken a #rrggbb color by factor f (0..1). */
export const shade = (hex: string, f: number) =>
  '#' +
  [1, 3, 5]
    .map((i) =>
      Math.round(parseInt(hex.slice(i, i + 2), 16) * f)
        .toString(16)
        .padStart(2, '0'),
    )
    .join('');

const stroke = (d: string, w = 2.4, color = INK, o = 1) => <Path d={d} fill="none" stroke={color} strokeWidth={w} strokeLinecap="round" strokeLinejoin="round" strokeOpacity={o} />;
const mirror = (node: ReactNode) => <G transform="translate(100 0) scale(-1 1)">{node}</G>;
const star = (cx: number, cy: number, R: number, r: number) =>
  'M' +
  Array.from({ length: 10 }, (_, i) => {
    const a = (Math.PI / 5) * i - Math.PI / 2;
    const rad = i % 2 ? r : R;
    return `${(cx + rad * Math.cos(a)).toFixed(1)} ${(cy + rad * Math.sin(a)).toFixed(1)}`;
  }).join('L') +
  'Z';

// ── background ──────────────────────────────────────────────────────────────
export const BG_COLORS = ['#FFD6A5', '#BDF2C8', '#9BE8F5', '#A8C8FF', '#C9BEFF', '#FFC8F0', '#FFF0A0', '#FFB4B4', '#FFB8CF', '#A9F0DF'];

const W = '#FFFFFF';
const DOTS = [[14, 16], [34, 8], [66, 10], [86, 22], [10, 52], [90, 56], [18, 84], [84, 86], [50, 5]];
export const PATTERNS: ReactNode[] = [
  null,
  DOTS.map(([x, y]) => <Circle key={`${x}${y}`} cx={x} cy={y} r={2.4} fill={W} fillOpacity={0.45} />),
  <Circle key="halo" cx={50} cy={50} r={40} fill={W} fillOpacity={0.3} />,
  <Path key="stripes" d="M0 36L36 0H54L0 54ZM0 78L78 0H96L0 96ZM46 100L100 46V64L64 100Z" fill={W} fillOpacity={0.25} />,
  <G key="confetti" fillOpacity={0.55} fill={W}>
    <Circle cx={16} cy={20} r={3} />
    <Circle cx={86} cy={14} r={2.4} />
    <Circle cx={90} cy={62} r={3} />
    <Circle cx={10} cy={64} r={2.4} />
    <Path d="M26 8l5 3M78 34l4 4M8 40l5-2M88 82l-4 4M22 90l5-3" stroke={W} strokeOpacity={0.65} strokeWidth={2.2} strokeLinecap="round" />
    <Path d={star(70, 10, 4, 1.8)} />
    <Path d={star(14, 80, 4, 1.8)} />
  </G>,
];

// ── skin & face ─────────────────────────────────────────────────────────────
export const SKINS = ['#FFE0C7', '#F7CDA6', '#EBB68B', '#D79B6A', '#B97B4E', '#946038', '#6F4426', '#4E2F1B'];

export const FACES = [
  'M30 46C30 34.5 38.5 26 50 26S70 34.5 70 46 61.5 67 50 67 30 57.5 30 46Z',
  'M32 45C32 33.5 39.5 24 50 24S68 33.5 68 45 62 69 50 69 32 56.5 32 45Z',
  'M31 42C31 32 38 26 50 26S69 32 69 42V50C69 60 61 67 50 67S31 60 31 50Z',
  'M30 42C30 32 38 26 50 26S70 32 70 42C70 54 60 68 50 68S30 54 30 42Z',
];

// ── hair ────────────────────────────────────────────────────────────────────
export const HAIR_COLORS = ['#2B1D14', '#4A2C17', '#7B4A22', '#B5772F', '#E3B04B', '#C4452D', '#9A9AA6', '#FF5FA2', '#3E7BFA', '#8E5BE8', '#22B38A', '#F5EDE0'];

const shine = <Path d="M38 25.5Q46 21 55 22.5" fill="none" stroke={W} strokeOpacity={0.35} strokeWidth={3} strokeLinecap="round" />;
const CAP = 'M29 45C26 28 37 19.5 50 19.5S74 28 71 45C69 39 67 35 63 32.5C55 37 43 36.5 36 32C33 35 31 39 29 45Z';
const SWOOP = 'M29 47C25 27 37 19 51 19.5S76 28 71 47C70 41 68 38 66 36C58 36 46 33 38 28C35 33 32 40 29 47Z';
const BANGS = 'M29 46C27 28 38 20 50 20S73 28 71 46C70 40 70 36 68 34C58 38 42 38 32 34C30 36 29 40 29 46Z';
const PARTED = 'M29 48C26 28 37 19.5 50 19.5S74 28 71 48C69 40 63 33 50 31.5C37 33 31 40 29 48Z';
const HIJAB_OUT = 'M24 50C22 28 34 17 50 17S78 28 76 50C76 60 75 68 72 77Q50 90 28 77C25 68 24 60 24 50Z';

export const HAIRS: { back?: (h: string, s: string) => ReactNode; front?: (h: string, s: string) => ReactNode }[] = [
  {}, // bald
  { front: (h) => <><Path d={CAP} fill={h} />{shine}</> }, // short
  { // long
    back: (h) => <Path d="M27 46C25 26 36 19 50 19S75 26 73 46C74 62 76 74 80 86Q50 90 20 86C24 74 26 62 27 46Z" fill={h} />,
    front: (h) => <><Path d={PARTED} fill={h} />{shine}</>,
  },
  { // curly
    back: (h) => (
      <G fill={h}>
        {[[28, 46, 8], [28, 34, 9], [35, 24, 10], [50, 20, 11], [65, 24, 10], [72, 34, 9], [72, 46, 8]].map(([x, y, r]) => <Circle key={`${x}${y}`} cx={x} cy={y} r={r} />)}
      </G>
    ),
    front: (h) => (
      <G fill={h}>
        {[[37, 31, 6.5], [50, 28.5, 7.5], [63, 31, 6.5], [31, 38, 4.5], [69, 38, 4.5]].map(([x, y, r]) => <Circle key={`${x}${y}`} cx={x} cy={y} r={r} />)}
      </G>
    ),
  },
  { back: (h, s) => <><Circle cx={50} cy={14} r={9.5} fill={h} /><Path d="M43 12Q50 8 57 12" fill="none" stroke={s} strokeWidth={2} strokeLinecap="round" /></>, front: (h) => <Path d={CAP} fill={h} /> }, // bun
  { // hijab
    back: (h) => <Path d={HIJAB_OUT} fill={h} />,
    front: (h, s) => (
      <>
        <Path d={`${HIJAB_OUT}M33.5 46C33.5 36 40.5 29.5 50 29.5S66.5 36 66.5 46 60.5 65 50 65 33.5 56 33.5 46Z`} fill={h} fillRule="evenodd" />
        <Path d="M33.5 46C33.5 36 40.5 29.5 50 29.5S66.5 36 66.5 46 60.5 65 50 65 33.5 56 33.5 46Z" fill="none" stroke={s} strokeWidth={1.6} strokeOpacity={0.55} />
        <Path d="M37 82Q42 76 46 74M63 82Q58 76 54 74" fill="none" stroke={s} strokeWidth={1.6} strokeLinecap="round" strokeOpacity={0.5} />
      </>
    ),
  },
  { // braids
    back: (h, s) => (
      <>
        {[26, 74].map((x) => (
          <G key={x}>
            <Path d={`M${x - 4} 50C${x - 7} 58 ${x - 6} 64 ${x} 66S${x + 7} 58 ${x + 4} 50Z`} fill={h} />
            {[60, 67, 74, 81].map((y, i) => <Ellipse key={y} cx={x + (i % 2 ? 1 : -1)} cy={y} rx={5} ry={4.4} fill={i % 2 ? shade(h, 0.88) : h} />)}
            <Circle cx={x} cy={86} r={2.4} fill={PINK} />
          </G>
        ))}
      </>
    ),
    front: (h) => <><Path d={PARTED} fill={h} />{shine}</>,
  },
  { // mohawk
    front: (h, s) => (
      <>
        <Path d="M30 44C28 30 38 22 50 22S72 30 70 44C68 36 64 30 50 29S32 36 30 44Z" fill={h} fillOpacity={0.3} />
        <Path d="M40 31L40 17L45.5 23L50 8L54.5 23L60 17L60 31Q50 27 40 31Z" fill={h} />
        <Path d="M50 12L50 27" stroke={s} strokeWidth={1.6} strokeLinecap="round" strokeOpacity={0.5} />
      </>
    ),
  },
  { // afro
    back: (h) => <Circle cx={50} cy={39} r={29} fill={h} />,
    front: (h) => <Path d="M30 46C28 36 36 29.5 50 29.5S72 36 70 46C66 38 60 34.5 50 34.5S34 38 30 46Z" fill={h} />,
  },
  { // space buns
    back: (h, s) => (
      <>
        {[30, 70].map((x) => (
          <G key={x}>
            <Circle cx={x} cy={21} r={9} fill={h} />
            <Path d={`M${x - 6} 20Q${x} 16 ${x + 6} 20`} fill="none" stroke={s} strokeWidth={1.8} strokeLinecap="round" />
          </G>
        ))}
      </>
    ),
    front: (h) => <Path d={CAP} fill={h} />,
  },
  { // bob
    back: (h) => <Path d="M27 48C25 26 36 19 50 19S75 26 73 48C74 56 73 62 71 67Q50 72 29 67C27 62 26 56 27 48Z" fill={h} />,
    front: (h) => <><Path d={BANGS} fill={h} />{shine}</>,
  },
  { front: (h) => <><Path d={SWOOP} fill={h} />{shine}</> }, // side swoop
];

// ── expressions (eyes, brows, mouth) ────────────────────────────────────────
const dotEyes = (ry = 3.2, rx = 2.6) => (
  <>
    {[41, 59].map((x) => (
      <G key={x}>
        <Ellipse cx={x} cy={46.5} rx={rx} ry={ry} fill={INK} />
        <Circle cx={x + 0.9} cy={45.3} r={0.95} fill={W} />
      </G>
    ))}
  </>
);
const brows = (lift = 0, tiltRight = 0) => (
  <>
    {stroke(`M37.5 ${40.2 - lift}Q41 ${38.5 - lift} 44.5 ${39.6 - lift}`, 1.8, INK, 0.55)}
    {stroke(`M55.5 ${39.6 - lift - tiltRight}Q59 ${38.5 - lift - tiltRight} 62.5 ${40.2 - lift}`, 1.8, INK, 0.55)}
  </>
);
const tongue = <Path d="M46.5 60.5Q50 58.5 53.5 60.5Q52 62.6 50 62.6Q48 62.6 46.5 60.5Z" fill={PINK} />;
const happyEyes = stroke('M37.5 47.5Q41 42 44.5 47.5M55.5 47.5Q59 42 62.5 47.5', 2.4);

export const EXPRESSIONS: ReactNode[] = [
  // happy
  <>{brows()}{dotEyes()}<Path d="M43.5 54.5Q50 55.5 56.5 54.5Q55 63 50 63Q45 63 43.5 54.5Z" fill={INK} />{tongue}</>,
  // grin
  <>{brows(0.5)}{happyEyes}<Path d="M41 54H59Q58.5 64.5 50 64.5T41 54Z" fill={INK} /><Path d="M42.6 54.4H57.4Q57.2 58 50 58T42.6 54.4Z" fill={W} /></>,
  // calm
  <>{brows()}{dotEyes(2.6, 2.2)}{stroke('M45.5 57Q50 60 54.5 57', 2.2)}</>,
  // wink
  <>{brows(0, 0.8)}<Ellipse cx={41} cy={46.5} rx={2.6} ry={3.2} fill={INK} /><Circle cx={41.9} cy={45.3} r={0.95} fill={W} />{stroke('M55.5 47.5Q59 42.5 62.5 47.5', 2.4)}{stroke('M44 55.5Q50 62 56.5 55.5', 2.4)}</>,
  // surprised
  <>{brows(2.5)}{[41, 59].map((x) => <G key={x}><Circle cx={x} cy={46.5} r={3.6} fill={INK} /><Circle cx={x + 1.1} cy={45.2} r={1.2} fill={W} /></G>)}<Ellipse cx={50} cy={59} rx={3.2} ry={4.2} fill={INK} /></>,
  // cool
  <>
    {brows(0, 1.2)}
    {[41, 59].map((x) => <Path key={x} d={`M${x - 3.6} 46H${x + 3.6}Q${x + 3.6} 50.6 ${x} 50.6Q${x - 3.6} 50.6 ${x - 3.6} 46Z`} fill={INK} />)}
    {stroke('M37 46H45M55 46H63', 2.2)}
    {stroke('M44.5 57Q50 60 56 55.5', 2.4)}
  </>,
  // dreamy
  <>{brows(0.5)}{stroke('M37.5 46Q41 50 44.5 46M55.5 46Q59 50 62.5 46', 2.4)}{stroke('M46 56.5Q50 59.5 54 56.5', 2.4)}</>,
  // silly
  <>
    {brows(0.5, 1.5)}
    <Ellipse cx={41} cy={46.5} rx={3.2} ry={3.8} fill={INK} /><Circle cx={42.1} cy={45.1} r={1.1} fill={W} />
    <Ellipse cx={59} cy={46.5} rx={2.4} ry={2.9} fill={INK} /><Circle cx={59.8} cy={45.6} r={0.9} fill={W} />
    <Path d="M42.5 54.5H57.5Q57 60 50 60.5Q43 60 42.5 54.5Z" fill={INK} />
    <Path d="M47 59.2H53V62.5Q53 65 50 65Q47 65 47 62.5Z" fill={PINK} />
  </>,
];

// ── glasses ─────────────────────────────────────────────────────────────────
const FRAME = '#3B2F4A';
const lens = { fill: W, fillOpacity: 0.2, stroke: FRAME, strokeWidth: 1.9 } as const;
export const GLASSES: ReactNode[] = [
  null,
  <>
    <Circle cx={41} cy={46.5} r={7} {...lens} /><Circle cx={59} cy={46.5} r={7} {...lens} />
    {stroke('M48 46Q50 44.5 52 46M34 45L30.5 44M66 45L69.5 44', 1.8, FRAME)}
  </>,
  <>
    <Rect x={34} y={40} width={14} height={12} rx={3.5} {...lens} /><Rect x={52} y={40} width={14} height={12} rx={3.5} {...lens} />
    {stroke('M48 45Q50 43.5 52 45M34 44L30.5 43M66 44L69.5 43', 1.8, FRAME)}
  </>,
  <>
    <Path d="M33.5 41H48.5V47Q48.5 53.5 41 53.5Q33.5 53.5 33.5 47Z" fill={INK} />
    <Path d="M51.5 41H66.5V47Q66.5 53.5 59 53.5Q51.5 53.5 51.5 47Z" fill={INK} />
    {stroke('M48.5 43H51.5M33.5 42L30.5 41M66.5 42L69.5 41M36.5 44.5L39 43M54.5 44.5L57 43', 1.8, FRAME)}
    {stroke('M36.5 44.5L39 43M54.5 44.5L57 43', 1.6, W, 0.5)}
  </>,
  (() => {
    const cat = <Path d="M33.5 43Q33.5 40.5 38 41.2L47.5 43.2Q49 50 42 52Q34.5 52.5 33.5 43Z" fill={W} fillOpacity={0.2} stroke="#E0457B" strokeWidth={1.9} strokeLinejoin="round" />;
    return <>{cat}{mirror(cat)}{stroke('M48 44.5Q50 43.2 52 44.5M33.5 43L30.5 41.5M66.5 43L69.5 41.5', 1.8, '#E0457B')}</>;
  })(),
];

// ── outfits ─────────────────────────────────────────────────────────────────
export const OUTFIT_COLORS = ['#FF6B6B', '#FFB020', '#3DCC91', '#4D9DFF', '#8B7CFF', '#FF7EB6', '#2E3A59', '#F5F0E6', '#1FA7A0', '#E4572E'];

const body = (neck: string, c: string) => <Path d={`M14 100C14 85 26 77 42 74.5${neck}L58 74.5C74 77 86 85 86 100Z`} fill={c} />;

export const OUTFITS: ((c: string, s: string) => ReactNode)[] = [
  // tee
  (c, s) => <>{body('Q50 81 58 74.5', c)}{stroke('M42 74.5Q50 81 58 74.5', 2.2, s, 0.7)}</>,
  // hoodie
  (c, s) => (
    <>
      {body('Q50 79 58 74.5', c)}
      <Path d="M35 100L39 91H61L65 100Z" fill={s} fillOpacity={0.45} />
      {stroke('M39 75C41 83 59 83 61 75', 5, s, 0.85)}
      {stroke('M45.5 81.5V92M54.5 81.5V92', 1.8, W, 0.9)}
    </>
  ),
  // turtleneck
  (c, s) => <>{body('Q50 74 58 74.5', c)}<Rect x={42} y={65} width={16} height={13} rx={5} fill={c} />{stroke('M42.5 71H57.5', 1.6, s, 0.5)}</>,
  // polo
  (c) => (
    <>
      {body('L50 87 L58 74.5', c)}
      <Path d="M41 73.5L50 87L42.5 88.5L34.5 78Z" fill={W} />
      <Path d="M59 73.5L50 87L57.5 88.5L65.5 78Z" fill={W} />
      <Circle cx={50} cy={93} r={1.3} fill={INK} fillOpacity={0.5} />
    </>
  ),
  // dress
  (c) => <>{body('Q50 91 58 74.5', c)}{stroke('M43 76Q50 88 57 76', 1.5, GOLD)}<Circle cx={50} cy={84.6} r={1.9} fill={GOLD} /></>,
  // overalls
  (c) => (
    <>
      <Path d="M14 100C14 85 26 77 42 74.5Q50 81 58 74.5C74 77 86 85 86 100Z" fill="#FFF4E0" />
      <Path d="M28 100V91Q28 86 33 86H67Q72 86 72 91V100Z" fill={c} />
      {stroke('M35 87L32.5 76.5M65 87L67.5 76.5', 5.2, c)}
      <Circle cx={35} cy={88.5} r={1.7} fill={GOLD} /><Circle cx={65} cy={88.5} r={1.7} fill={GOLD} />
      <Path d="M43 93H57V98H43Z" fill={INK} fillOpacity={0.12} />
    </>
  ),
  // blazer
  (c, s) => (
    <>
      {body('Q50 80 58 74.5', W)}
      <Path d="M14 100C14 85 26 77 38 75L50 94L46 100Z" fill={c} />
      <Path d="M86 100C86 85 74 77 62 75L50 94L54 100Z" fill={c} />
      <Path d="M38 75L50 94L44 94L35 79Z" fill={s} />
      <Path d="M62 75L50 94L56 94L65 79Z" fill={s} />
    </>
  ),
];

// ── accessories ─────────────────────────────────────────────────────────────
export const ACCESSORIES: ((c: string, s: string) => ReactNode)[] = [
  () => null,
  // headphones
  (c, s) => (
    <>
      {stroke('M28.5 48C26 14 74 14 71.5 48', 3.6, c)}
      <Rect x={24.5} y={42} width={8} height={15} rx={4} fill={c} /><Rect x={67.5} y={42} width={8} height={15} rx={4} fill={c} />
      <Rect x={24.5} y={42} width={3.4} height={15} rx={1.7} fill={s} /><Rect x={72.1} y={42} width={3.4} height={15} rx={1.7} fill={s} />
    </>
  ),
  // bow
  (c, s) => (
    <>
      <Path d="M35 24L24 16.5Q22 24 24 31.5Z" fill={c} /><Path d="M35 24L46 16.5Q48 24 46 31.5Z" fill={c} />
      <Circle cx={35} cy={24} r={3.6} fill={s} />
    </>
  ),
  // cap
  (c, s) => (
    <>
      <Path d="M28.5 37C27 22 38 15 50 15S73 22 71.5 37Z" fill={c} />
      <Path d="M27 37Q50 33 79 38.5Q79 43 70 42Q50 39 27 41.5Z" fill={s} />
      <Circle cx={50} cy={15.3} r={2.2} fill={s} />
    </>
  ),
  // earrings
  () => (
    <>
      {[30, 70].map((x) => (
        <G key={x}>
          <Circle cx={x} cy={53} r={2.3} fill={GOLD} /><Circle cx={x} cy={58} r={1.9} fill={GOLD} />
        </G>
      ))}
    </>
  ),
  // pencil behind ear
  () => (
    <>
      {stroke('M70 45L79 31.5', 4.2, GOLD)}
      {stroke('M70 45L69.2 46.2', 4.2, '#F5D6A0')}
      {stroke('M79 31.5L80.5 29.3', 4.2, PINK)}
      {stroke('M77.4 33.9L78.5 32.3', 4.2, '#B9B9C6')}
    </>
  ),
  // star clip
  (c) => <Path d={star(35, 28, 7, 3)} fill={c} stroke={W} strokeWidth={1.2} strokeLinejoin="round" />,
  // flower
  (c) => (
    <>
      {[0, 72, 144, 216, 288].map((a) => <Circle key={a} cx={64 + 4.6 * Math.cos((a * Math.PI) / 180)} cy={26 + 4.6 * Math.sin((a * Math.PI) / 180)} r={3.6} fill={c} />)}
      <Circle cx={64} cy={26} r={2.8} fill={GOLD} />
    </>
  ),
];
