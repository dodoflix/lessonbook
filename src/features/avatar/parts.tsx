/**
 * Character art: flat, soft shapes on a 100×100 canvas. Head centered at (50,46), shoulders from y≈74.
 * Each table is indexed by the matching AvatarSpec field; `COUNTS` in spec.ts must equal the table sizes.
 * Stored specs are indexes: only ever append to a table, never reorder or remove (index 0 is "none"/the first-release look).
 * Colors here are artwork (not UI chrome), so they live with the shapes.
 */
import type { ReactNode } from 'react';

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

/** Perceived brightness 0..1 of a #rrggbb color. */
export const lum = (hex: string) => (0.299 * parseInt(hex.slice(1, 3), 16) + 0.587 * parseInt(hex.slice(3, 5), 16) + 0.114 * parseInt(hex.slice(5, 7), 16)) / 255;

const stroke = (d: string, w = 2.4, color = INK, o = 1) => <path d={d} fill="none" stroke={color} strokeWidth={w} strokeLinecap="round" strokeLinejoin="round" strokeOpacity={o} />;
const mirror = (node: ReactNode) => <g transform="translate(100 0) scale(-1 1)">{node}</g>;
/** The node and its mirror image (left feature → both sides). */
const duo = (node: ReactNode) => (
  <>
    {node}
    {mirror(node)}
  </>
);
const star = (cx: number, cy: number, R: number, r: number) =>
  'M' +
  Array.from({ length: 10 }, (_, i) => {
    const a = (Math.PI / 5) * i - Math.PI / 2;
    const rad = i % 2 ? r : R;
    return `${(cx + rad * Math.cos(a)).toFixed(1)} ${(cy + rad * Math.sin(a)).toFixed(1)}`;
  }).join('L') +
  'Z';
const heart = (x: number, y: number, s: number) => `M${x} ${y + s * 0.9}C${x - s * 1.6} ${y - s * 0.2} ${x - s * 0.9} ${y - s * 1.3} ${x} ${y - s * 0.4}C${x + s * 0.9} ${y - s * 1.3} ${x + s * 1.6} ${y - s * 0.2} ${x} ${y + s * 0.9}Z`;
const sparkle = (x: number, y: number, r: number) => `M${x} ${y - r}Q${x} ${y} ${x + r} ${y}Q${x} ${y} ${x} ${y + r}Q${x} ${y} ${x - r} ${y}Q${x} ${y} ${x} ${y - r}Z`;

// ── background ──────────────────────────────────────────────────────────────
export const BG_COLORS = ['#FFD6A5', '#BDF2C8', '#9BE8F5', '#A8C8FF', '#C9BEFF', '#FFC8F0', '#FFF0A0', '#FFB4B4', '#FFB8CF', '#A9F0DF', '#FFE08A', '#D4E8A0', '#8FD3C8', '#7FA7FF', '#B79CFF', '#F5A3C7', '#F2A07B', '#2E3A59', '#3A2D5C', '#1E4D4A'];

const W = '#FFFFFF';
const RAYS = Array.from({ length: 6 }, (_, i) => {
  const [a, b] = [i * 60, i * 60 + 30].map((deg) => [50 + 90 * Math.cos((deg * Math.PI) / 180), 50 + 90 * Math.sin((deg * Math.PI) / 180)]);
  return `M50 50L${a[0].toFixed(1)} ${a[1].toFixed(1)}L${b[0].toFixed(1)} ${b[1].toFixed(1)}Z`;
}).join('');

/** Large flat shape behind the character, drawn in a darker tone of the background colour. */
export const BG_SHAPES: ((c: string) => ReactNode)[] = [
  () => null,
  (c) => <path d="M100 0V100H0Z" fill={shade(c, 0.9)} />, // split
  (c) => <rect y={66} width={100} height={34} fill={shade(c, 0.88)} />, // horizon
  (c) => <circle cx={50} cy={50} r={46} fill={shade(c, 0.9)} />, // disc
  (c) => <circle cx={50} cy={50} r={40} fill="none" stroke={shade(c, 0.88)} strokeWidth={7} />, // ring
  (c) => <rect x={9} y={9} width={82} height={82} rx={26} fill={shade(c, 0.9)} />, // tile
  (c) => <path d="M18 100V46C18 26 32 12 50 12S82 26 82 46V100Z" fill={shade(c, 0.9)} />, // arch
  () => <path d={RAYS} fill={W} fillOpacity={0.22} />, // sunburst
  (c) => <path d="M12 56C6 30 28 6 54 10S96 30 90 58C86 82 60 96 36 90S16 76 12 56Z" fill={shade(c, 0.9)} />, // blob
];

const DOTS = [[14, 16], [34, 8], [66, 10], [86, 22], [10, 52], [90, 56], [18, 84], [84, 86], [50, 5]];
const TWINKLE = [[14, 16, 3.4], [34, 8, 2.4], [70, 12, 3.6], [88, 30, 2.6], [10, 54, 3], [92, 58, 3.4], [16, 84, 3.6], [86, 86, 2.8], [50, 5, 2.2]];
export const PATTERNS: ReactNode[] = [
  null,
  DOTS.map(([x, y]) => <circle key={`${x}${y}`} cx={x} cy={y} r={2.4} fill={W} fillOpacity={0.45} />),
  <circle key="halo" cx={50} cy={50} r={40} fill={W} fillOpacity={0.3} />,
  <path key="stripes" d="M0 36L36 0H54L0 54ZM0 78L78 0H96L0 96ZM46 100L100 46V64L64 100Z" fill={W} fillOpacity={0.25} />,
  <g key="confetti" fillOpacity={0.55} fill={W}>
    <circle cx={16} cy={20} r={3} />
    <circle cx={86} cy={14} r={2.4} />
    <circle cx={90} cy={62} r={3} />
    <circle cx={10} cy={64} r={2.4} />
    <path d="M26 8l5 3M78 34l4 4M8 40l5-2M88 82l-4 4M22 90l5-3" stroke={W} strokeOpacity={0.65} strokeWidth={2.2} strokeLinecap="round" />
    <path d={star(70, 10, 4, 1.8)} />
    <path d={star(14, 80, 4, 1.8)} />
  </g>,
  // waves
  <g key="waves" fill="none" stroke={W} strokeOpacity={0.4} strokeWidth={2.4} strokeLinecap="round">
    {[9, 21, 33].map((y) => <path key={y} d={`M-4 ${y}Q8 ${y - 6} 20 ${y}T44 ${y}T68 ${y}T92 ${y}T116 ${y}`} />)}
  </g>,
  // grid
  <path key="grid" d="M20 0V100M40 0V100M60 0V100M80 0V100M0 20H100M0 40H100M0 60H100M0 80H100" stroke={W} strokeOpacity={0.35} strokeWidth={1.4} />,
  // hearts
  <g key="hearts" fill={W} fillOpacity={0.5}>
    {DOTS.map(([x, y]) => <path key={`${x}${y}`} d={heart(x, y, 2.6)} />)}
  </g>,
  // stars
  <g key="stars" fill={W} fillOpacity={0.5}>
    {DOTS.map(([x, y], i) => <path key={`${x}${y}`} d={star(x, y, 3 + (i % 3), 1.4 + (i % 3) * 0.3)} />)}
  </g>,
  // rings
  <g key="rings" fill="none" stroke={W} strokeOpacity={0.3} strokeWidth={2}>
    {[22, 34, 46, 58].map((r) => <circle key={r} cx={50} cy={50} r={r} />)}
  </g>,
  // sparkles
  <g key="sparkles" fill={W} fillOpacity={0.6}>
    {TWINKLE.map(([x, y, r]) => <path key={`${x}${y}`} d={sparkle(x, y, r)} />)}
  </g>,
  // chevrons
  <g key="chevrons" fill="none" stroke={W} strokeOpacity={0.35} strokeWidth={2.4} strokeLinecap="round" strokeLinejoin="round">
    {[10, 24, 38].map((y) => <path key={y} d={`M-2 ${y}L12.5 ${y + 8}L27 ${y}L41.5 ${y + 8}L56 ${y}L70.5 ${y + 8}L85 ${y}L99.5 ${y + 8}`} />)}
  </g>,
];

// ── skin & face ─────────────────────────────────────────────────────────────
export const SKINS = ['#FFE0C7', '#F7CDA6', '#EBB68B', '#D79B6A', '#B97B4E', '#946038', '#6F4426', '#4E2F1B', '#FFF1E6', '#F8D7D0', '#F2B8A8', '#E2B26A', '#C9A66B', '#E5A08A', '#7A4A3A', '#3A2418'];

export const FACES = [
  'M30 46C30 34.5 38.5 26 50 26S70 34.5 70 46 61.5 67 50 67 30 57.5 30 46Z',
  'M32 45C32 33.5 39.5 24 50 24S68 33.5 68 45 62 69 50 69 32 56.5 32 45Z',
  'M31 42C31 32 38 26 50 26S69 32 69 42V50C69 60 61 67 50 67S31 60 31 50Z',
  'M30 42C30 32 38 26 50 26S70 32 70 42C70 54 60 68 50 68S30 54 30 42Z',
  'M29 46C29 33.5 38 26 50 26S71 33.5 71 46 62 68 50 68 29 58.5 29 46Z', // wide
  'M33 44C33 31 40 23 50 23S67 31 67 44 62 70 50 70 33 57 33 44Z', // long
  'M35 38C37 29 43 25 50 25S63 29 65 38C71 44 70 50 66 56C62 63 56 69 50 69S38 63 34 56C30 50 29 44 35 38Z', // diamond
  'M30 42C30 31 39 25 50 25S70 31 70 42C70 53 59 63 50 70C41 63 30 53 30 42Z', // heart
  'M30 38C30 29 38 25 50 25S70 29 70 38V54C70 62 61 68 50 68S30 62 30 54Z', // boxy
  'M33 40C33 30 40 25 50 25S67 30 67 40C67 48 71 56 66 62C62 67 56 69 50 69S38 67 34 62C29 56 33 48 33 40Z', // pear
];

export const EARS: ((skin: string, shadow: string) => ReactNode)[] = [
  (s) => (
    <>
      <circle cx={30.5} cy={48} r={4.4} fill={s} />
      <circle cx={69.5} cy={48} r={4.4} fill={s} />
    </>
  ),
  (s) => <>{[31.5, 68.5].map((x) => <circle key={x} cx={x} cy={48} r={3.2} fill={s} />)}</>, // small
  (s) => <>{[29.6, 70.4].map((x) => <circle key={x} cx={x} cy={49} r={5.8} fill={s} />)}</>, // big
  (s, sh) => duo(<><path d="M31 44L18 32L33 52Z" fill={s} /><path d="M29 43L23 37L31 48Z" fill={sh} /></>), // elf
];

export const NOSES: ((n: string) => ReactNode)[] = [
  () => null,
  (n) => <circle cx={50} cy={51.4} r={1.1} fill={n} />,
  (n) => <ellipse cx={50} cy={51.5} rx={2.3} ry={1.7} fill={n} />,
  (n) => stroke('M49.4 48.6V51.8Q49.4 52.8 51.6 52.4', 1.6, n),
  (n) => <path d="M50 49.4L52.8 52.6H47.2Z" fill={n} stroke={n} strokeWidth={1} strokeLinejoin="round" />,
  (n) => (
    <>
      <ellipse cx={48.3} cy={52} rx={0.95} ry={0.7} fill={n} />
      <ellipse cx={51.7} cy={52} rx={0.95} ry={0.7} fill={n} />
    </>
  ),
  (n) => stroke('M50 46.4V52Q50 53.4 52.6 52.8', 1.5, n),
  (n) => <ellipse cx={50} cy={51} rx={3.2} ry={2.4} fill={n} fillOpacity={0.8} />,
];

const PINK_CHEEK = '#FF6F8E';
export const BLUSH: ReactNode[] = [
  <>
    <ellipse cx={36.5} cy={53} rx={4} ry={2.6} fill={PINK_CHEEK} fillOpacity={0.3} />
    <ellipse cx={63.5} cy={53} rx={4} ry={2.6} fill={PINK_CHEEK} fillOpacity={0.3} />
  </>,
  null,
  <>
    <ellipse cx={36.5} cy={53} rx={4.6} ry={3} fill={PINK_CHEEK} fillOpacity={0.55} />
    <ellipse cx={63.5} cy={53} rx={4.6} ry={3} fill={PINK_CHEEK} fillOpacity={0.55} />
  </>,
  <>
    <path d={heart(36.5, 53, 2.6)} fill={PINK_CHEEK} fillOpacity={0.6} />
    <path d={heart(63.5, 53, 2.6)} fill={PINK_CHEEK} fillOpacity={0.6} />
  </>,
  <path d="M33 52Q41 49 50 51Q59 49 67 52Q60 56 50 54Q40 56 33 52Z" fill={PINK_CHEEK} fillOpacity={0.28} />, // sunburn band
];

const dots = (pts: number[][], r: number, color: string) => pts.map(([x, y]) => <circle key={`${x}${y}`} cx={x} cy={y} r={r} fill={color} />);
const NOSE_FRECKLES = [[45, 51], [48, 49.6], [52, 49.6], [55, 51], [50, 52.2], [43, 52.4], [57, 52.4]];
const CHEEK_FRECKLES = [[35, 51], [38, 53.4], [41, 51.4], [37, 55.6], [34, 54.4]];
export const FRECKLES: ((skin: string) => ReactNode)[] = [
  () => null,
  (s) => dots(NOSE_FRECKLES, 0.75, shade(s, 0.7)),
  (s) => (
    <>
      {dots(CHEEK_FRECKLES, 0.8, shade(s, 0.7))}
      {dots(CHEEK_FRECKLES.map(([x, y]) => [100 - x, y]), 0.8, shade(s, 0.7))}
    </>
  ),
  (s) => (
    <>
      {dots(NOSE_FRECKLES, 0.85, shade(s, 0.68))}
      {dots(CHEEK_FRECKLES, 0.85, shade(s, 0.68))}
      {dots(CHEEK_FRECKLES.map(([x, y]) => [100 - x, y]), 0.85, shade(s, 0.68))}
    </>
  ),
];

export const MARKS: ((skin: string) => ReactNode)[] = [
  () => null,
  () => <circle cx={37.5} cy={57.4} r={1.15} fill={INK} fillOpacity={0.75} />, // mole
  () => <circle cx={57.6} cy={52.8} r={1} fill={INK} fillOpacity={0.75} />, // beauty mark
  () => (
    // scar through the brow
    <>
      {stroke('M39 36.2L42.4 42.2', 1.5, '#C57A7A', 0.9)}
      {stroke('M37.8 38.6L40.6 37.6M39.6 41.2L42.4 40.2', 1.1, '#C57A7A', 0.9)}
    </>
  ),
  () => (
    <g transform="rotate(-28 62 54)">
      <rect x={55.5} y={51.4} width={13} height={5} rx={2.4} fill="#F4D3AE" />
      <rect x={60} y={51.4} width={4} height={5} fill="#E3A978" />
    </g>
  ),
  () => <path d={star(63, 55, 4.8, 2.1)} fill={GOLD} stroke="#E59A00" strokeWidth={0.8} strokeLinejoin="round" />,
  () => <path d={heart(63, 55, 3.2)} fill="#FF4F7B" />,
  () => <path d="M36.4 51Q34.4 54.4 36.4 55.6Q38.4 54.4 36.4 51Z" fill="#7FD1FF" />, // tear
  () => duo(<path d="M31.5 52.4L38 53.8M31.5 56L38 56.2M32.6 59.4L38.4 58.4" fill="none" stroke={INK} strokeOpacity={0.55} strokeWidth={1.2} strokeLinecap="round" />), // whiskers
  () => <circle cx={50} cy={37.6} r={1.7} fill="#D8344A" />, // bindi
];

// ── hair ────────────────────────────────────────────────────────────────────
export const HAIR_COLORS = ['#2B1D14', '#4A2C17', '#7B4A22', '#B5772F', '#E3B04B', '#C4452D', '#9A9AA6', '#FF5FA2', '#3E7BFA', '#8E5BE8', '#22B38A', '#F5EDE0', '#0E0E12', '#8A5A33', '#D9A066', '#F2D58A', '#A5311F', '#E4E4EC', '#3A3A48', '#FF8A3D', '#47D6E8', '#B07CFF', '#2C3E8C', '#FFB3C7'];

const shine = <path d="M38 25.5Q46 21 55 22.5" fill="none" stroke={W} strokeOpacity={0.35} strokeWidth={3} strokeLinecap="round" />;
const shineLow = <path d="M38 28.5Q46 24.8 55 26.2" fill="none" stroke={W} strokeOpacity={0.35} strokeWidth={3} strokeLinecap="round" />;
const CAP = 'M29 45C26 28 37 19.5 50 19.5S74 28 71 45C69 39 67 35 63 32.5C55 37 43 36.5 36 32C33 35 31 39 29 45Z';
const SWOOP = 'M29 47C25 27 37 19 51 19.5S76 28 71 47C70 41 68 38 66 36C58 36 46 33 38 28C35 33 32 40 29 47Z';
const BANGS = 'M29 46C27 28 38 20 50 20S73 28 71 46C70 40 70 36 68 34C58 38 42 38 32 34C30 36 29 40 29 46Z';
const PARTED = 'M29 48C26 28 37 19.5 50 19.5S74 28 71 48C69 40 63 33 50 31.5C37 33 31 40 29 48Z';
const HIJAB_OUT = 'M24 50C22 28 34 17 50 17S78 28 76 50C76 60 75 68 72 77Q50 90 28 77C25 68 24 60 24 50Z';
const LONG_BACK = 'M27 46C25 26 36 19 50 19S75 26 73 46C74 62 76 74 80 86Q50 90 20 86C24 74 26 62 27 46Z';
const FACE_HOLE = 'M33.5 46C33.5 36 40.5 29.5 50 29.5S66.5 36 66.5 46 60.5 65 50 65 33.5 56 33.5 46Z';
const HIJAB_LONG = 'M24 50C22 28 34 17 50 17S78 28 76 50C77 66 79 80 82 94Q50 100 18 94C21 80 23 66 24 50Z';

export interface Hair {
  back?: (h: string, s: string) => ReactNode;
  front?: (h: string, s: string) => ReactNode;
}

export const HAIRS: Hair[] = [
  {}, // bald
  { front: (h) => <><path d={CAP} fill={h} />{shine}</> }, // short
  { // long
    back: (h) => <path d="M27 46C25 26 36 19 50 19S75 26 73 46C74 62 76 74 80 86Q50 90 20 86C24 74 26 62 27 46Z" fill={h} />,
    front: (h) => <><path d={PARTED} fill={h} />{shine}</>,
  },
  { // curly
    back: (h) => (
      <g fill={h}>
        {[[28, 46, 8], [28, 34, 9], [35, 24, 10], [50, 20, 11], [65, 24, 10], [72, 34, 9], [72, 46, 8]].map(([x, y, r]) => <circle key={`${x}${y}`} cx={x} cy={y} r={r} />)}
      </g>
    ),
    front: (h) => (
      <g fill={h}>
        {[[37, 31, 6.5], [50, 28.5, 7.5], [63, 31, 6.5], [31, 38, 4.5], [69, 38, 4.5]].map(([x, y, r]) => <circle key={`${x}${y}`} cx={x} cy={y} r={r} />)}
      </g>
    ),
  },
  { back: (h, s) => <><circle cx={50} cy={14} r={9.5} fill={h} /><path d="M43 12Q50 8 57 12" fill="none" stroke={s} strokeWidth={2} strokeLinecap="round" /></>, front: (h) => <path d={CAP} fill={h} /> }, // bun
  { // hijab
    back: (h) => <path d={HIJAB_OUT} fill={h} />,
    front: (h, s) => (
      <>
        <path d={`${HIJAB_OUT}M33.5 46C33.5 36 40.5 29.5 50 29.5S66.5 36 66.5 46 60.5 65 50 65 33.5 56 33.5 46Z`} fill={h} fillRule="evenodd" />
        <path d="M33.5 46C33.5 36 40.5 29.5 50 29.5S66.5 36 66.5 46 60.5 65 50 65 33.5 56 33.5 46Z" fill="none" stroke={s} strokeWidth={1.6} strokeOpacity={0.55} />
        <path d="M37 82Q42 76 46 74M63 82Q58 76 54 74" fill="none" stroke={s} strokeWidth={1.6} strokeLinecap="round" strokeOpacity={0.5} />
      </>
    ),
  },
  { // braids
    back: (h, s) => (
      <>
        {[26, 74].map((x) => (
          <g key={x}>
            <path d={`M${x - 4} 50C${x - 7} 58 ${x - 6} 64 ${x} 66S${x + 7} 58 ${x + 4} 50Z`} fill={h} />
            {[60, 67, 74, 81].map((y, i) => <ellipse key={y} cx={x + (i % 2 ? 1 : -1)} cy={y} rx={5} ry={4.4} fill={i % 2 ? shade(h, 0.88) : h} />)}
            <circle cx={x} cy={86} r={2.4} fill={PINK} />
          </g>
        ))}
      </>
    ),
    front: (h) => <><path d={PARTED} fill={h} />{shine}</>,
  },
  { // mohawk
    front: (h, s) => (
      <>
        <path d="M30 44C28 30 38 22 50 22S72 30 70 44C68 36 64 30 50 29S32 36 30 44Z" fill={h} fillOpacity={0.3} />
        <path d="M40 31L40 17L45.5 23L50 8L54.5 23L60 17L60 31Q50 27 40 31Z" fill={h} />
        <path d="M50 12L50 27" stroke={s} strokeWidth={1.6} strokeLinecap="round" strokeOpacity={0.5} />
      </>
    ),
  },
  { // afro
    back: (h) => <circle cx={50} cy={39} r={29} fill={h} />,
    front: (h) => <path d="M30 46C28 36 36 29.5 50 29.5S72 36 70 46C66 38 60 34.5 50 34.5S34 38 30 46Z" fill={h} />,
  },
  { // space buns
    back: (h, s) => (
      <>
        {[30, 70].map((x) => (
          <g key={x}>
            <circle cx={x} cy={21} r={9} fill={h} />
            <path d={`M${x - 6} 20Q${x} 16 ${x + 6} 20`} fill="none" stroke={s} strokeWidth={1.8} strokeLinecap="round" />
          </g>
        ))}
      </>
    ),
    front: (h) => <path d={CAP} fill={h} />,
  },
  { // bob
    back: (h) => <path d="M27 48C25 26 36 19 50 19S75 26 73 48C74 56 73 62 71 67Q50 72 29 67C27 62 26 56 27 48Z" fill={h} />,
    front: (h) => <><path d={BANGS} fill={h} />{shine}</>,
  },
  { front: (h) => <><path d={SWOOP} fill={h} />{shine}</> }, // side swoop
  // ── added after the first release ──
  { front: (h) => <><path d="M31 43C29 30.5 38 23.5 50 23.5S71 30.5 69 43C67 37 62 33 56 32C48 34 41 33.5 36 30C33 33 32 38 31 43Z" fill={h} />{shineLow}</> }, // 12 pixie
  { front: (h) => <path d="M30.5 42C29 30 38 23.5 50 23.5S71 30 69.5 42C66 35 60 30.5 50 30.5S34 35 30.5 42Z" fill={h} fillOpacity={0.72} /> }, // 13 buzz cut
  { front: (h) => <><path d={CAP} fill={h} /><path d="M33 31C30 14 52 5 68 19C62 17 56 20 53 25C47 25 40 26 33 31Z" fill={h} />{shine}</> }, // 14 quiff
  { // 15 high ponytail
    back: (h) => <><path d="M58 24C70 4 98 12 90 42C88 34 84 28 76 27Z" fill={h} /><circle cx={68} cy={22} r={3} fill={PINK} /></>,
    front: (h) => <><path d={CAP} fill={h} />{shine}</>,
  },
  { // 16 side ponytail
    back: (h) => <path d="M66 28C84 28 92 52 84 84C80 72 76 60 70 50Z" fill={h} />,
    front: (h) => <><path d={PARTED} fill={h} />{shine}<circle cx={72.5} cy={38} r={2.8} fill={PINK} /></>,
  },
  { // 17 pigtails
    back: (h) => (
      <>
        {[24, 76].map((x) => (
          <g key={x}>
            <path d={`M${x - 6} 38C${x - 12} 50 ${x - 9} 64 ${x} 68C${x + 9} 64 ${x + 12} 50 ${x + 6} 38Z`} fill={h} />
            <circle cx={x} cy={39} r={3} fill={PINK} />
          </g>
        ))}
      </>
    ),
    front: (h) => <><path d={PARTED} fill={h} />{shine}</>,
  },
  { // 18 side braid
    back: (h) => (
      <>
        {[0, 1, 2, 3, 4].map((i) => <ellipse key={i} cx={74 + (i % 2 ? 1.2 : -1.2)} cy={52 + i * 8} rx={5.2 - i * 0.4} ry={4.6} fill={i % 2 ? shade(h, 0.88) : h} />)}
        <circle cx={74} cy={90} r={2.4} fill={PINK} />
      </>
    ),
    front: (h) => <><path d={PARTED} fill={h} />{shine}</>,
  },
  { back: (h) => <g fill={h}><circle cx={26} cy={26} r={12} /><circle cx={74} cy={26} r={12} /></g>, front: (h) => <path d={CAP} fill={h} /> }, // 19 afro puffs
  { // 20 big curls
    back: (h) => (
      <g fill={h}>
        {[[28, 46, 8], [28, 34, 9], [35, 24, 10], [50, 20, 11], [65, 24, 10], [72, 34, 9], [72, 46, 8], [25, 56, 9], [24, 66, 9], [29, 75, 8], [75, 56, 9], [76, 66, 9], [71, 75, 8]].map(([x, y, r]) => <circle key={`${x}${y}`} cx={x} cy={y} r={r} />)}
      </g>
    ),
    front: (h) => (
      <g fill={h}>
        {[[37, 31, 6.5], [50, 28.5, 7.5], [63, 31, 6.5], [31, 38, 4.5], [69, 38, 4.5]].map(([x, y, r]) => <circle key={`${x}${y}`} cx={x} cy={y} r={r} />)}
      </g>
    ),
  },
  { // 21 coily
    back: (h) => (
      <g fill={h}>
        <circle cx={50} cy={39} r={26} />
        {Array.from({ length: 14 }, (_, i) => <circle key={i} cx={50 + 26 * Math.cos((i * 2 * Math.PI) / 14)} cy={39 + 26 * Math.sin((i * 2 * Math.PI) / 14)} r={4.4} />)}
      </g>
    ),
    front: (h) => (
      <g fill={h}>
        <path d="M30 46C28 36 36 29.5 50 29.5S72 36 70 46C66 38 60 34.5 50 34.5S34 38 30 46Z" />
        {[[36, 36], [43, 33.6], [50, 33], [57, 33.6], [64, 36]].map(([x, y]) => <circle key={x} cx={x} cy={y} r={3.4} />)}
      </g>
    ),
  },
  { // 22 locs
    back: (h, s) => (
      <>
        {duo(
          <>
            {[[25.5, 84], [30.5, 80], [35.5, 76]].map(([x, y]) => <path key={x} d={`M${x} 36V${y}`} stroke={h} strokeWidth={4.8} strokeLinecap="round" />)}
            {stroke('M25.5 60V72M30.5 56V68M35.5 52V64', 1.2, s, 0.4)}
          </>,
        )}
      </>
    ),
    front: (h, s) => (
      <>
        <path d={CAP} fill={h} />
        {stroke('M38 22Q39 28 38 33M46 21Q47 27 46 32M54 21Q53 27 54 32M62 22Q61 28 62 33', 1.4, s, 0.45)}
      </>
    ),
  },
  { // 23 cornrows
    front: (h, s) => (
      <>
        <path d={CAP} fill={h} />
        {stroke('M36.5 33C36 27 40 22.5 46 20.5M43.5 34C43.5 28 46 23 50 20M50 34.5V20M56.5 34C56.5 28 54 23 50 20M63.5 33C64 27 60 22.5 54 20.5', 1.5, s, 0.55)}
      </>
    ),
  },
  { back: (h) => <><path d={LONG_BACK} fill={h} /><circle cx={50} cy={13} r={8.5} fill={h} /></>, front: (h) => <><path d={PARTED} fill={h} />{shine}</> }, // 24 half-up bun
  { back: (h) => <path d={LONG_BACK} fill={h} />, front: (h) => <><path d={BANGS} fill={h} />{shine}</> }, // 25 long with bangs
  { // 26 wavy long
    back: (h) => <path d="M27 46C25 26 36 19 50 19S75 26 73 46C75 58 72 66 76 74C79 80 74 84 78 90Q64 86 50 90Q36 86 22 90C26 84 21 80 24 74C28 66 25 58 27 46Z" fill={h} />,
    front: (h) => <><path d={PARTED} fill={h} />{shine}</>,
  },
  { // 27 lob with flip
    back: (h) => <path d="M27 48C25 26 36 19 50 19S75 26 73 48C75 58 79 66 82 70Q78 74 70 68Q50 72 30 68Q22 74 18 70C21 66 25 58 27 48Z" fill={h} />,
    front: (h) => <><path d={SWOOP} fill={h} />{shine}</>,
  },
  { // 28 long side fringe
    back: (h) => <>{duo(<path d="M28 48C26 56 28 62 33 64L35 52Z" fill={h} />)}</>,
    front: (h) => <><path d="M29 47C25 27 37 19 51 19.5S76 28 71 47C71 41 70 37 68 35C58 36 48 37 43 39.5C37 41 32 43 29 47Z" fill={h} />{shine}</>,
  },
  { // 29 mullet
    back: (h) => <path d="M30 48C27 60 29 72 38 76Q50 70 62 76C71 72 73 60 70 48Z" fill={h} />,
    front: (h) => <><path d={CAP} fill={h} />{shine}</>,
  },
  { front: (h) => <path d="M28.5 46C26 27 38 19.5 50 19.5S74 27 71.5 46C71 38 70 36 69 35C58 38.5 42 38.5 31 35C30 36 29 38 28.5 46Z" fill={h} /> }, // 30 bowl cut
  { front: (h) => <><path d="M29 47C25 27 37 19.5 50 19.5S75 27 71 47C70 40 66 34 56 30C54 33 51 34 50 34C49 34 46 33 44 30C34 34 30 40 29 47Z" fill={h} />{shine}</> }, // 31 curtains
  { // 32 long hijab
    back: (h) => <path d={HIJAB_LONG} fill={h} />,
    front: (h, s) => (
      <>
        <path d={`${HIJAB_LONG}${FACE_HOLE}`} fill={h} fillRule="evenodd" />
        <path d={FACE_HOLE} fill="none" stroke={s} strokeWidth={1.6} strokeOpacity={0.55} />
        <path d="M37 88Q42 80 46 76M63 88Q58 80 54 76" fill="none" stroke={s} strokeWidth={1.6} strokeLinecap="round" strokeOpacity={0.5} />
      </>
    ),
  },
  { front: (h) => <><path d="M33 31C30 14 38 7 50 7S70 14 67 31C60 27 40 27 33 31Z" fill={h} /><path d={CAP} fill={h} />{shine}</> }, // 33 high top
];

/** Styles that stand above the crown; under a hat they collapse to a plain cap of hair so nothing pokes through. */
export const HAIR_TALL = new Set([3, 4, 7, 8, 9, 14, 15, 19, 20, 21, 24, 33]);
const CAP_HAIR: Hair = { front: (h) => <path d={CAP} fill={h} /> };

/** What a headwear piece does to the hair under it: `top` sits on the crown, `open` (bands, crowns) leaves hair alone, `all` covers it. */
export type Cover = 'top' | 'open' | 'all' | undefined;
export const hairFor = (hair: number, cover: Cover): Hair => (cover === 'all' ? {} : cover === 'top' && HAIR_TALL.has(hair) ? CAP_HAIR : HAIRS[hair]);

// ── facial hair ─────────────────────────────────────────────────────────────
const MOUTH_HOLE = 'M40 59A10 7 0 1 0 60 59A10 7 0 1 0 40 59Z';
const BEARD_SHORT = 'M30.5 46C30 55 33.5 64 41 69Q50 72.5 59 69C66.5 64 70 55 69.5 46C67 50 63.5 52.5 59 52.5C55 50.4 45 50.4 41 52.5C36.5 52.5 33 50 30.5 46Z';
const BEARD_FULL = 'M30 44C28.5 56 33 67 41 72Q50 77 59 72C67 67 71.5 56 70 44C67.5 49.5 63.5 52 59 52C55 49.4 45 49.4 41 52C36.5 52 32.5 49.5 30 44Z';
const BEARD_LONG = 'M30 44C28 58 32 72 40 80Q50 92 60 80C68 72 72 58 70 44C67.5 49.5 63.5 52 59 52C55 49.4 45 49.4 41 52C36.5 52 32.5 49.5 30 44Z';
const beard = (d: string, o = 1) => (h: string) => <path d={`${d}${MOUTH_HOLE}`} fill={h} fillOpacity={o} fillRule="evenodd" />;
const moustache = (h: string) => <path d="M41.5 53.6C44 50.6 48 51.6 50 52.8C52 51.6 56 50.6 58.5 53.6C56 56.4 52.5 55.4 50 54.8C47.5 55.4 44 56.4 41.5 53.6Z" fill={h} />;

/** `under` is drawn behind the mouth (beard with a hole for it), `over` on top (moustache over the lip). */
export const FACIAL_HAIR: { under?: (h: string) => ReactNode; over?: (h: string) => ReactNode }[] = [
  {},
  { under: beard(BEARD_SHORT, 0.32) }, // stubble
  { over: moustache },
  { over: (h) => stroke('M50 53.6C46 53.6 43.4 55.2 41.2 54C39.6 53.2 39.2 52.4 39.6 51.4M50 53.6C54 53.6 56.6 55.2 58.8 54C60.4 53.2 60.8 52.4 60.4 51.4', 2.8, h) }, // handlebar
  { over: (h) => stroke('M43 53.4Q50 51.4 57 53.4', 1.6, h) }, // pencil
  { under: (h) => <path d="M43 64.8Q50 67.4 57 64.8Q58.4 70.5 50 73Q41.6 70.5 43 64.8Z" fill={h} />, over: moustache }, // goatee
  { under: beard(BEARD_SHORT) },
  { under: beard(BEARD_FULL), over: moustache },
  { under: beard(BEARD_LONG), over: moustache },
  { under: (h) => duo(<path d="M30.2 42C29 50 31 56 34 58L35.5 50Z" fill={h} />), over: moustache }, // mutton chops
  { under: (h) => stroke('M30.4 46C30 56 34 65 41 69Q50 72 59 69C66 65 70 56 69.6 46', 3.2, h) }, // chin strap
];

// ── expressions (eyes, brows, mouth) ────────────────────────────────────────
const dotEyes = (ry = 3.2, rx = 2.6, c = INK) => (
  <>
    {[41, 59].map((x) => (
      <g key={x}>
        <ellipse cx={x} cy={46.5} rx={rx} ry={ry} fill={c} />
        <circle cx={x + 0.9} cy={45.3} r={0.95} fill={W} />
      </g>
    ))}
  </>
);
const brows = (lift = 0, tiltRight = 0) => (
  <>
    {stroke(`M37.5 ${40.2 - lift}Q41 ${38.5 - lift} 44.5 ${39.6 - lift}`, 1.8, INK, 0.55)}
    {stroke(`M55.5 ${39.6 - lift - tiltRight}Q59 ${38.5 - lift - tiltRight} 62.5 ${40.2 - lift}`, 1.8, INK, 0.55)}
  </>
);
const tongue = <path d="M46.5 60.5Q50 58.5 53.5 60.5Q52 62.6 50 62.6Q48 62.6 46.5 60.5Z" fill={PINK} />;
const happyEyes = stroke('M37.5 47.5Q41 42 44.5 47.5M55.5 47.5Q59 42 62.5 47.5', 2.4);
/** Open mouths are filled with ink; a lip colour outlines them. */
const ink = (lip: string) => (lip === INK ? { fill: INK } : { fill: INK, stroke: lip, strokeWidth: 1.6, strokeLinejoin: 'round' as const });

interface Expression {
  b: ReactNode;
  e: (c: string) => ReactNode;
  m: (lip: string) => ReactNode;
}
export const EXPRESSIONS: Expression[] = [
  // happy
  { b: brows(), e: (c) => dotEyes(3.2, 2.6, c), m: (l) => <><path d="M43.5 54.5Q50 55.5 56.5 54.5Q55 63 50 63Q45 63 43.5 54.5Z" {...ink(l)} />{tongue}</> },
  // grin
  { b: brows(0.5), e: () => happyEyes, m: (l) => <><path d="M41 54H59Q58.5 64.5 50 64.5T41 54Z" {...ink(l)} /><path d="M42.6 54.4H57.4Q57.2 58 50 58T42.6 54.4Z" fill={W} /></> },
  // calm
  { b: brows(), e: (c) => dotEyes(2.6, 2.2, c), m: (l) => stroke('M45.5 57Q50 60 54.5 57', 2.2, l) },
  // wink
  {
    b: brows(0, 0.8),
    e: (c) => <><ellipse cx={41} cy={46.5} rx={2.6} ry={3.2} fill={c} /><circle cx={41.9} cy={45.3} r={0.95} fill={W} />{stroke('M55.5 47.5Q59 42.5 62.5 47.5', 2.4)}</>,
    m: (l) => stroke('M44 55.5Q50 62 56.5 55.5', 2.4, l),
  },
  // surprised
  {
    b: brows(2.5),
    e: (c) => <>{[41, 59].map((x) => <g key={x}><circle cx={x} cy={46.5} r={3.6} fill={c} /><circle cx={x + 1.1} cy={45.2} r={1.2} fill={W} /></g>)}</>,
    m: (l) => <ellipse cx={50} cy={59} rx={3.2} ry={4.2} {...ink(l)} />,
  },
  // cool
  {
    b: brows(0, 1.2),
    e: (c) => (
      <>
        {[41, 59].map((x) => <path key={x} d={`M${x - 3.6} 46H${x + 3.6}Q${x + 3.6} 50.6 ${x} 50.6Q${x - 3.6} 50.6 ${x - 3.6} 46Z`} fill={c} />)}
        {stroke('M37 46H45M55 46H63', 2.2)}
      </>
    ),
    m: (l) => stroke('M44.5 57Q50 60 56 55.5', 2.4, l),
  },
  // dreamy
  { b: brows(0.5), e: () => stroke('M37.5 46Q41 50 44.5 46M55.5 46Q59 50 62.5 46', 2.4), m: (l) => stroke('M46 56.5Q50 59.5 54 56.5', 2.4, l) },
  // silly
  {
    b: brows(0.5, 1.5),
    e: (c) => (
      <>
        <ellipse cx={41} cy={46.5} rx={3.2} ry={3.8} fill={c} /><circle cx={42.1} cy={45.1} r={1.1} fill={W} />
        <ellipse cx={59} cy={46.5} rx={2.4} ry={2.9} fill={c} /><circle cx={59.8} cy={45.6} r={0.9} fill={W} />
      </>
    ),
    m: (l) => (
      <>
        <path d="M42.5 54.5H57.5Q57 60 50 60.5Q43 60 42.5 54.5Z" {...ink(l)} />
        <path d="M47 59.2H53V62.5Q53 65 50 65Q47 65 47 62.5Z" fill={PINK} />
      </>
    ),
  },
  // ── added after the first release ──
  // grumpy
  {
    b: <>{stroke('M37 37.6L45 40.6', 2, INK, 0.7)}{stroke('M63 37.6L55 40.6', 2, INK, 0.7)}</>,
    e: (c) => dotEyes(2.4, 2.4, c),
    m: (l) => stroke('M45 59.5Q50 56 55 59.5', 2.4, l),
  },
  // sad
  {
    b: <>{stroke('M37.5 40.4Q41 38.6 44.5 37.6', 1.8, INK, 0.6)}{stroke('M55.5 37.6Q59 38.6 62.5 40.4', 1.8, INK, 0.6)}</>,
    e: (c) => dotEyes(3, 2.5, c),
    m: (l) => stroke('M45.5 59Q50 55.8 54.5 59', 2.4, l),
  },
  // smirk
  { b: brows(0, 2.2), e: (c) => dotEyes(2.8, 2.4, c), m: (l) => stroke('M44 57.5Q49 60.5 56.5 54.5', 2.4, l) },
  // laughing
  {
    b: brows(1),
    e: () => happyEyes,
    m: (l) => (
      <>
        <path d="M40 53.5H60Q59 66 50 66Q41 66 40 53.5Z" {...ink(l)} />
        <path d="M41.5 54H58.5Q58.2 57.2 50 57.2T41.5 54Z" fill={W} />
        <path d="M44 63Q50 58.8 56 63Q53 65.4 50 65.4Q47 65.4 44 63Z" fill={PINK} />
      </>
    ),
  },
  // in love
  {
    b: brows(0.5),
    e: (c) => <>{[41, 59].map((x) => <path key={x} d={heart(x, 46.5, 3.6)} fill={c === INK ? '#FF4F7B' : c} />)}</>,
    m: (l) => stroke('M44 55.5Q50 61 56 55.5', 2.4, l),
  },
  // sleepy
  {
    b: brows(),
    e: (c) => (
      <>
        {[41, 59].map((x) => <ellipse key={x} cx={x} cy={47} rx={2.6} ry={1.5} fill={c} />)}
        {stroke('M37.5 45.6Q41 43.6 44.5 45.6M55.5 45.6Q59 43.6 62.5 45.6', 1.6)}
      </>
    ),
    m: (l) => <ellipse cx={50} cy={58.5} rx={2.6} ry={3.2} {...ink(l)} />,
  },
];

// Overrides: index 0 means "as the expression draws it".
export const EYE_COLORS = [INK, '#6B3E26', '#8A6A2F', '#2E9E6B', '#3E7BFA', '#59B8F5', '#7C8798', '#8E5BE8', '#FF5FA2', '#E3A02B'];
const eyePair = (f: (x: number, s: 1 | -1) => ReactNode) => [[41, -1], [59, 1]].map(([x, s]) => <g key={x}>{f(x, s as 1 | -1)}</g>);
const glint = (x: number, y = 45.3, r = 0.95) => <circle cx={x + 0.9} cy={y} r={r} fill={W} />;
export const EYES: ((c: string) => ReactNode)[] = [
  () => null,
  (c) => eyePair((x) => <><ellipse cx={x} cy={46.5} rx={3.3} ry={3.5} fill={c} />{glint(x)}</>), // round
  (c) => eyePair((x) => <><ellipse cx={x} cy={46.5} rx={3.4} ry={2.3} fill={c} />{glint(x, 45.7, 0.8)}</>), // almond
  (c) => eyePair((x) => <><ellipse cx={x} cy={46.5} rx={2.4} ry={4.3} fill={c} />{glint(x, 44.6)}</>), // tall
  (c) => eyePair((x) => <><path d={`M${x - 3.6} 46H${x + 3.6}Q${x + 3.6} 50 ${x} 50Q${x - 3.6} 50 ${x - 3.6} 46Z`} fill={c} />{stroke(`M${x - 4} 46H${x + 4}`, 2)}</>), // sleepy lids
  (c) => eyePair((x) => <><ellipse cx={x} cy={46.5} rx={4} ry={4.6} fill={c} /><ellipse cx={x} cy={46.8} rx={1.9} ry={2.4} fill={INK} /><circle cx={x + 1.3} cy={44.6} r={1.3} fill={W} /><circle cx={x - 1.3} cy={48.4} r={0.6} fill={W} /></>), // big iris
  (c) => eyePair((x) => <><ellipse cx={x} cy={46.5} rx={4.2} ry={4} fill={W} stroke={INK} strokeWidth={1.1} /><circle cx={x + 0.6} cy={46.6} r={2.4} fill={c} /><circle cx={x + 1.4} cy={45.6} r={0.8} fill={W} /></>), // white of the eye
  (c) => eyePair((x, s) => <><ellipse cx={x} cy={46.5} rx={3} ry={3.2} fill={c} transform={`rotate(${s * 14} ${x} 46.5)`} />{glint(x)}</>), // droopy
  (c) => eyePair((x, s) => <><ellipse cx={x} cy={46.5} rx={3.6} ry={2.4} fill={c} transform={`rotate(${-s * 16} ${x} 46.5)`} />{stroke(`M${x + s * 3.4} 46Q${x + s * 5.4} 44.6 ${x + s * 6} 43.4`, 1.6)}</>), // cat
  (c) => eyePair((x) => <path d={star(x, 46.5, 4.2, 1.9)} fill={c === INK ? GOLD : c} stroke={INK} strokeWidth={0.6} strokeLinejoin="round" />),
  (c) => eyePair((x) => <path d={heart(x, 46.5, 3.6)} fill={c === INK ? '#FF4F7B' : c} />),
  (c) => eyePair((x) => <circle cx={x} cy={46.5} r={1.7} fill={c} />), // beady
];

const browMark = (d: string, w: number, b: string) => duo(stroke(d, w, b));
export const BROWS: ((b: string) => ReactNode)[] = [
  () => null,
  () => null, // none
  (b) => browMark('M37 40Q41 37.6 45 39.2', 3.4, b), // thick
  (b) => browMark('M37.5 40.4Q41 36 44.8 38.6', 1.3, b), // thin arch
  (b) => browMark('M37.5 39.2H44.5', 2.2, b), // flat
  (b) => browMark('M37.5 37.6L44.5 40.4', 2.4, b), // stern
  (b) => browMark('M37.5 36.8Q41 34.2 44.5 35.6', 2, b), // raised
  (b) => <>{browMark('M36.8 40.2Q41 37.4 45 39', 3.6, b)}{browMark('M38 38.2Q41 36.4 44 37.2', 1.4, b)}</>, // bushy
  (b) => stroke('M37 40Q41 37.8 50 39.4Q59 37.8 63 40', 2.6, b), // unibrow
];

export const LASHES: ReactNode[] = [
  null,
  duo(stroke('M37.3 45.4L35.4 44.2M37.9 44.1L36.6 42.4', 1.5)),
  duo(stroke('M37.2 45.6L34.4 44.2M37.6 44L35.4 41.4M38.8 42.8L37.6 40.2', 1.5)),
  duo(<>{stroke('M37.4 46.4L33.6 43.8', 2.1)}{stroke('M37.6 45Q41 42.8 44.6 44.8', 1.4)}</>), // wing
  duo(<>{stroke('M37 46Q41 42 45 45.4', 2.4)}{stroke('M37 45.6L34.6 43.6M38.2 43.6L36.6 41.2', 1.6)}</>), // bold liner
];

export const LIP_COLORS = [INK, '#D94F70', '#B8325A', '#E8746A', '#8E3B5A', '#FF8FB1', '#7A4BCB', '#2E7D6B'];
export const MOUTHS: ((lip: string) => ReactNode)[] = [
  () => null,
  (l) => stroke('M44 55.5Q50 61 56 55.5', 2.4, l), // smile
  (l) => <><path d="M42 54.5H58Q57 63.5 50 63.5T42 54.5Z" {...ink(l)} /><path d="M43.2 54.9H56.8Q56.6 57.6 50 57.6T43.2 54.9Z" fill={W} /></>, // open smile
  (l) => <><path d="M43 54.5H57Q56.5 61.5 50 61.5T43 54.5Z" fill={W} stroke={l} strokeWidth={2.2} strokeLinejoin="round" />{stroke('M50 55.4V60', 1, l, 0.6)}</>, // toothy
  (l) => stroke('M45 58H55', 2.4, l), // neutral
  (l) => stroke('M45 60Q50 56 55 60', 2.4, l), // frown
  (l) => stroke('M44.5 57Q50 60 56 55.5', 2.4, l), // smirk
  (l) => <ellipse cx={50} cy={58.5} rx={2.4} ry={3} {...ink(l)} />, // oh
  (l) => <><path d="M47 57.4H53V61.5Q53 64 50 64Q47 64 47 61.5Z" fill={PINK} />{stroke('M44 56.5Q50 60 56 56.5', 2.4, l)}</>, // tongue out
  (l) => <>{stroke('M44 56Q47 59.4 50 56Q53 59.4 56 56', 2.2, l)}{stroke('M50 53.8V56', 2, l)}</>, // cat
  (l) => <path d="M46 57.6Q50 55.4 54 57.6Q50 61.6 46 57.6Z" fill={l === INK ? '#E8647C' : l} />, // pout
  (l) => <><path d="M43.5 54.5Q50 56 56.5 54.5Q55 62.5 50 62.5Q45 62.5 43.5 54.5Z" {...ink(l)} /><path d="M48.4 54.9H51.6V58H48.4Z" fill={W} /></>, // gap tooth
  (l) => <><path d="M40.5 53.5Q50 51.5 59.5 53.5Q57.5 66 50 66Q42.5 66 40.5 53.5Z" {...ink(l)} /><path d="M44 63Q50 58.5 56 63Q53 65.6 50 65.6Q47 65.6 44 63Z" fill={PINK} /></>, // laugh
];

// ── glasses ─────────────────────────────────────────────────────────────────
const FRAME = '#3B2F4A';
const lens = (f: string) => ({ fill: W, fillOpacity: 0.2, stroke: f, strokeWidth: 1.9 }) as const;
/** Each style has its own frame colour; a chosen colour (GLASS_COLORS) replaces it. */
export const GLASSES: ((f?: string) => ReactNode)[] = [
  () => null,
  (f = FRAME) => (
    <>
      <circle cx={41} cy={46.5} r={7} {...lens(f)} /><circle cx={59} cy={46.5} r={7} {...lens(f)} />
      {stroke('M48 46Q50 44.5 52 46M34 45L30.5 44M66 45L69.5 44', 1.8, f)}
    </>
  ),
  (f = FRAME) => (
    <>
      <rect x={34} y={40} width={14} height={12} rx={3.5} {...lens(f)} /><rect x={52} y={40} width={14} height={12} rx={3.5} {...lens(f)} />
      {stroke('M48 45Q50 43.5 52 45M34 44L30.5 43M66 44L69.5 43', 1.8, f)}
    </>
  ),
  (f = FRAME) => (
    <>
      <path d="M33.5 41H48.5V47Q48.5 53.5 41 53.5Q33.5 53.5 33.5 47Z" fill={INK} />
      <path d="M51.5 41H66.5V47Q66.5 53.5 59 53.5Q51.5 53.5 51.5 47Z" fill={INK} />
      {stroke('M48.5 43H51.5M33.5 42L30.5 41M66.5 42L69.5 41M36.5 44.5L39 43M54.5 44.5L57 43', 1.8, f)}
      {stroke('M36.5 44.5L39 43M54.5 44.5L57 43', 1.6, W, 0.5)}
    </>
  ),
  (f = '#E0457B') => {
    const cat = <path d="M33.5 43Q33.5 40.5 38 41.2L47.5 43.2Q49 50 42 52Q34.5 52.5 33.5 43Z" fill={W} fillOpacity={0.2} stroke={f} strokeWidth={1.9} strokeLinejoin="round" />;
    return <>{cat}{mirror(cat)}{stroke('M48 44.5Q50 43.2 52 44.5M33.5 43L30.5 41.5M66.5 43L69.5 41.5', 1.8, f)}</>;
  },
  // aviator
  (f = '#C9A227') => {
    const l = <path d="M33.2 41.4Q41 39.6 48.8 41.4Q49.6 50.6 43 53Q35.6 53.4 33.2 41.4Z" {...lens(f)} strokeLinejoin="round" />;
    return <>{l}{mirror(l)}{stroke('M49 42.6Q50 41.4 51 42.6M49 41Q50 40 51 41M33.4 42L30.5 41M66.6 42L69.5 41', 1.6, f)}</>;
  },
  // half rim
  (f = FRAME) => {
    const l = <><path d="M34 46.5Q34 41 41 41Q48 41 48 46.5Q48 52 41 52Q34 52 34 46.5Z" fill={W} fillOpacity={0.16} />{stroke('M34 46.5Q34 41 41 41Q48 41 48 46.5', 2.2, f)}</>;
    return <>{l}{mirror(l)}{stroke('M48 44.5Q50 43.4 52 44.5M34 44.5L30.5 43.5M66 44.5L69.5 43.5', 1.6, f)}</>;
  },
  // rimless
  (f = FRAME) => (
    <>
      <circle cx={41} cy={46.5} r={7} fill={W} fillOpacity={0.22} stroke={W} strokeOpacity={0.6} strokeWidth={1} />
      <circle cx={59} cy={46.5} r={7} fill={W} fillOpacity={0.22} stroke={W} strokeOpacity={0.6} strokeWidth={1} />
      {stroke('M48 45.6Q50 44.6 52 45.6M34 45L31 44M66 45L69 44', 1.2, f)}
    </>
  ),
  // heart shades
  (f = '#E0457B') => (
    <>
      <path d={heart(41, 46.4, 5.4)} fill={f} fillOpacity={0.9} /><path d={heart(59, 46.4, 5.4)} fill={f} fillOpacity={0.9} />
      {stroke('M47 44.6Q50 43.2 53 44.6M34.6 43.4L30.5 42M65.4 43.4L69.5 42', 1.6, f)}
      {stroke('M37 43.4L39.2 42.4M55 43.4L57.2 42.4', 1.4, W, 0.6)}
    </>
  ),
  // star shades
  (f = GOLD) => (
    <>
      <path d={star(41, 46.6, 7.8, 3.6)} fill={f} stroke={shade(f, 0.7)} strokeWidth={1} strokeLinejoin="round" /><path d={star(59, 46.6, 7.8, 3.6)} fill={f} stroke={shade(f, 0.7)} strokeWidth={1} strokeLinejoin="round" />
      {stroke('M48 45Q50 43.6 52 45M33.5 44L30.5 43M66.5 44L69.5 43', 1.5, shade(f, 0.7))}
    </>
  ),
  // wraparound shades
  (f = FRAME) => (
    <>
      <path d="M31.5 43.5Q50 40 68.5 43.5Q69 50 63 52Q57 52.6 52 49.4Q50 48.4 48 49.4Q43 52.6 37 52Q31 50 31.5 43.5Z" fill={INK} />
      {stroke('M31.5 43.5Q50 40 68.5 43.5M31.5 43.5L29.5 42.8M68.5 43.5L70.5 42.8', 2.2, f)}
      {stroke('M36 44.4L44 43.6', 1.6, W, 0.5)}
    </>
  ),
  // monocle
  (f = '#C9A227') => (
    <>
      <circle cx={59} cy={46.5} r={7.4} {...lens(f)} />
      {stroke('M65.8 51Q71 58 68 72', 1, f, 0.9)}
    </>
  ),
  // oversized round
  (f = FRAME) => (
    <>
      <circle cx={41} cy={46.5} r={8.2} {...lens(f)} strokeWidth={3.2} /><circle cx={59} cy={46.5} r={8.2} {...lens(f)} strokeWidth={3.2} />
      {stroke('M49 46.5Q50 45.4 51 46.5M33 45L30.5 44M67 45L69.5 44', 2, f)}
    </>
  ),
];
export const GLASS_COLORS = [FRAME, '#1F1B2E', '#8A5A33', '#C9CED8', GOLD, '#FF5FA2', '#3E7BFA', '#C4452D', '#22B38A', '#8E5BE8', '#F5F0E6'];

// ── outfits ─────────────────────────────────────────────────────────────────
export const OUTFIT_COLORS = ['#FF6B6B', '#FFB020', '#3DCC91', '#4D9DFF', '#8B7CFF', '#FF7EB6', '#2E3A59', '#F5F0E6', '#1FA7A0', '#E4572E', '#FF9F6B', '#B8E05C', '#7FD1FF', '#C7B3FF', '#D6336C', '#8C1D40', '#1E7A4C', '#9AA5B1', '#14161C', '#6B4A2F'];

/** Paints a pattern clipped to the given outline (`tag` keeps clip ids unique when an outfit has several). */
export type OutfitFill = (d: string, tag?: string) => ReactNode;
const grid = (shape: (x: number, y: number) => ReactNode, dx = 12, dy = 9) =>
  Array.from({ length: 28 }, (_, i) => {
    const r = Math.floor(i / 7);
    return <g key={i}>{shape(14 + (i % 7) * dx + (r % 2 ? dx / 2 : 0), 78 + r * dy)}</g>;
  });
export const OUTFIT_PATTERNS: ReactNode[] = [
  null,
  [77, 83, 89, 95].map((y) => <rect key={y} x={10} y={y} width={80} height={2.8} fill="currentColor" />), // stripes
  Array.from({ length: 10 }, (_, i) => <rect key={i} x={16 + i * 7.5} y={72} width={2.8} height={30} fill="currentColor" />), // pinstripes
  grid((x, y) => <circle cx={x} cy={y} r={1.7} fill="currentColor" />), // dots
  <path key="plaid" d="M10 82H90M10 92H90M24 72V102M40 72V102M56 72V102M72 72V102" stroke="currentColor" strokeWidth={2.2} />, // plaid
  grid((x, y) => <path d={star(x, y, 3.4, 1.5)} fill="currentColor" />, 12, 10), // stars
  grid((x, y) => <path d={heart(x, y, 2.2)} fill="currentColor" />, 12, 10), // hearts
  <path key="band" d="M8 100L50 74H62L20 100ZM32 100L74 74H78L36 100Z" fill="currentColor" />, // diagonal
];
/** The painter for pattern `kind` on an outfit of colour `base`: light ink on dark cloth, dark ink on light. */
export const outfitFill = (kind: number, id: string, base: string): OutfitFill | undefined => {
  if (!kind) return undefined;
  const dark = lum(base) < 0.55;
  return (d, tag = '') => (
    <>
      <clipPath id={id + tag}>
        <path d={d} />
      </clipPath>
      <g clipPath={`url(#${id + tag})`} color={dark ? W : shade(base, 0.62)} opacity={dark ? 0.4 : 0.38}>
        {OUTFIT_PATTERNS[kind]}
      </g>
    </>
  );
};

const body = (neck: string, c: string, p?: OutfitFill) => {
  const d = `M14 100C14 85 26 77 42 74.5${neck}L58 74.5C74 77 86 85 86 100Z`;
  return (
    <>
      <path d={d} fill={c} />
      {p?.(d)}
    </>
  );
};

export const OUTFITS: ((c: string, s: string, p: OutfitFill | undefined, skin: string) => ReactNode)[] = [
  // tee
  (c, s, p) => <>{body('Q50 81 58 74.5', c, p)}{stroke('M42 74.5Q50 81 58 74.5', 2.2, s, 0.7)}</>,
  // hoodie
  (c, s, p) => (
    <>
      {body('Q50 79 58 74.5', c, p)}
      <path d="M35 100L39 91H61L65 100Z" fill={s} fillOpacity={0.45} />
      {stroke('M39 75C41 83 59 83 61 75', 5, s, 0.85)}
      {stroke('M45.5 81.5V92M54.5 81.5V92', 1.8, W, 0.9)}
    </>
  ),
  // turtleneck
  (c, s, p) => <>{body('Q50 74 58 74.5', c, p)}<rect x={42} y={65} width={16} height={13} rx={5} fill={c} />{stroke('M42.5 71H57.5', 1.6, s, 0.5)}</>,
  // polo
  (c, _s, p) => (
    <>
      {body('L50 87 L58 74.5', c, p)}
      <path d="M41 73.5L50 87L42.5 88.5L34.5 78Z" fill={W} />
      <path d="M59 73.5L50 87L57.5 88.5L65.5 78Z" fill={W} />
      <circle cx={50} cy={93} r={1.3} fill={INK} fillOpacity={0.5} />
    </>
  ),
  // dress
  (c, _s, p) => <>{body('Q50 91 58 74.5', c, p)}{stroke('M43 76Q50 88 57 76', 1.5, GOLD)}<circle cx={50} cy={84.6} r={1.9} fill={GOLD} /></>,
  // overalls
  (c, _s, p) => (
    <>
      <path d="M14 100C14 85 26 77 42 74.5Q50 81 58 74.5C74 77 86 85 86 100Z" fill="#FFF4E0" />
      <path d="M28 100V91Q28 86 33 86H67Q72 86 72 91V100Z" fill={c} />
      {p?.('M28 100V91Q28 86 33 86H67Q72 86 72 91V100Z')}
      {stroke('M35 87L32.5 76.5M65 87L67.5 76.5', 5.2, c)}
      <circle cx={35} cy={88.5} r={1.7} fill={GOLD} /><circle cx={65} cy={88.5} r={1.7} fill={GOLD} />
      <path d="M43 93H57V98H43Z" fill={INK} fillOpacity={0.12} />
    </>
  ),
  // blazer
  (c, s, p) => (
    <>
      {body('Q50 80 58 74.5', W)}
      <path d="M14 100C14 85 26 77 38 75L50 94L46 100Z" fill={c} />
      {p?.('M14 100C14 85 26 77 38 75L50 94L46 100Z', 'a')}
      <path d="M86 100C86 85 74 77 62 75L50 94L54 100Z" fill={c} />
      {p?.('M86 100C86 85 74 77 62 75L50 94L54 100Z', 'b')}
      <path d="M38 75L50 94L44 94L35 79Z" fill={s} />
      <path d="M62 75L50 94L56 94L65 79Z" fill={s} />
    </>
  ),
  // ── added after the first release ──
  // sweater
  (c, s, p) => <>{body('Q50 79 58 74.5', c, p)}{stroke('M41 75.5Q50 83 59 75.5', 4.4, s, 0.9)}{stroke('M44 88V100M50 88V100M56 88V100', 1.6, s, 0.4)}</>,
  // button-up shirt
  (c, s, p) => (
    <>
      {body('Q50 79 58 74.5', c, p)}
      <path d="M41 73.5L50 83L43 88L34.5 78Z" fill={s} />
      <path d="M59 73.5L50 83L57 88L65.5 78Z" fill={s} />
      {stroke('M50 83V100', 1.4, s, 0.8)}
      <circle cx={50} cy={89} r={1.1} fill={W} fillOpacity={0.85} /><circle cx={50} cy={95} r={1.1} fill={W} fillOpacity={0.85} />
    </>
  ),
  // v-neck sweater over a collar
  (c, _s, p) => <>{body('L50 89 L58 74.5', c, p)}<path d="M41.4 74.2L50 88.2L58.6 74.2L55 72.8L50 78.8L45 72.8Z" fill={W} /></>,
  // jacket
  (c, s, p) => (
    <>
      {body('Q50 80 58 74.5', W)}
      <path d="M14 100C14 85 26 77 38 75L44 100Z" fill={c} />
      {p?.('M14 100C14 85 26 77 38 75L44 100Z', 'a')}
      <path d="M86 100C86 85 74 77 62 75L56 100Z" fill={c} />
      {p?.('M86 100C86 85 74 77 62 75L56 100Z', 'b')}
      <path d="M38 75L47 80L43 90Z" fill={s} /><path d="M62 75L53 80L57 90Z" fill={s} />
      {stroke('M44 100L38 75M56 100L62 75', 1.2, s, 0.8)}
    </>
  ),
  // open cardigan over a tee
  (c, s, p) => (
    <>
      {body('L50 96 L58 74.5', c, p)}
      <path d="M42.5 75.5Q50 82 57.5 75.5L55 100H45Z" fill={W} />
      {stroke('M42 74.5L50 96L58 74.5', 2.2, s, 0.7)}
    </>
  ),
  // tank top
  (c, s, p, skin) => (
    <>
      <path d="M14 100C14 85 26 77 42 74.5Q50 81 58 74.5C74 77 86 85 86 100Z" fill={skin} />
      <path d="M27 100C27 88 33 82 38 78L41 75Q50 83 59 75L62 78C67 82 73 88 73 100Z" fill={c} />
      {p?.('M27 100C27 88 33 82 38 78L41 75Q50 83 59 75L62 78C67 82 73 88 73 100Z')}
      {stroke('M41 75Q50 83 59 75', 1.6, s, 0.7)}
    </>
  ),
  // sailor collar
  (c, s, p) => (
    <>
      {body('Q50 81 58 74.5', W, p)}
      <path d="M42 74.5L34 76L40 90L50 83L60 90L66 76L58 74.5Q50 81 42 74.5Z" fill={c} />
      {stroke('M36 79L41 87M38.6 77.4L43.4 85M64 79L59 87M61.4 77.4L56.6 85', 1.3, W, 0.85)}
      <path d="M50 85L44 82V89Z" fill={s} /><path d="M50 85L56 82V89Z" fill={s} /><circle cx={50} cy={85.4} r={1.8} fill={s} />
    </>
  ),
];

// ── neckwear ────────────────────────────────────────────────────────────────
const pearlAt = (t: number) => [(1 - t) ** 2 * 40 + 2 * t * (1 - t) * 50 + t * t * 60, (1 - t) ** 2 * 74.5 + 2 * t * (1 - t) * 88 + t * t * 74.5];
export const NECKWEAR: ((c: string, s: string) => ReactNode)[] = [
  () => null,
  (c, s) => <><path d="M46.4 75.4H53.6L52.4 80H47.6Z" fill={s} /><path d="M47.6 80H52.4L55.5 98L50 101L44.5 98Z" fill={c} /></>, // tie
  (c, s) => <><path d="M50 78L41 73.5V82.5Z" fill={c} /><path d="M50 78L59 73.5V82.5Z" fill={c} /><circle cx={50} cy={78} r={2.4} fill={s} /></>, // bow tie
  (c, s) => <>{stroke('M38 72Q50 79 62 72', 7, c)}<path d="M54 76L62 95Q58 99 55 96L51 79Z" fill={s} />{stroke('M41 74Q50 79 59 74', 1.2, W, 0.45)}</>, // scarf
  (c) => <>{stroke('M40 74.5Q50 88 60 74.5', 1.4, GOLD)}<circle cx={50} cy={84} r={2.6} fill={c} stroke={GOLD} strokeWidth={0.9} /></>, // pendant
  () => <>{Array.from({ length: 9 }, (_, i) => { const [x, y] = pearlAt((i + 1) / 10); return <circle key={i} cx={x} cy={y} r={1.9} fill="#FFFDF5" stroke="#D9D2C0" strokeWidth={0.5} />; })}</>, // pearls
  (c, s) => <>{stroke('M42 74L48.6 90M58 74L51.4 90', 2.4, c)}<rect x={44} y={89} width={12} height={12} rx={2} fill={W} stroke={s} strokeWidth={1} /><circle cx={50} cy={94} r={2.2} fill={s} fillOpacity={0.55} />{stroke('M46.5 98.4H53.5', 1.4, s)}</>, // lanyard
  (c, s) => <><path d="M38 72Q50 77 62 72L50 90Z" fill={c} />{stroke('M38 72Q50 77 62 72', 1.6, s)}{dots([[47, 79], [53, 79], [50, 84]], 1.2, W)}</>, // neckerchief
  (c, s) => <>{stroke('M33 71Q50 90 67 71', 3.4, c)}{duo(<><rect x={29} y={69} width={8} height={13} rx={3.6} fill={c} /><rect x={29} y={69} width={3.4} height={13} rx={1.7} fill={s} /></>)}</>, // headphones around the neck
];

// ── headwear ────────────────────────────────────────────────────────────────
const beanie = (c: string, s: string) => (
  <>
    <path d="M28 31C26 20 37 12 50 12S74 20 72 31Z" fill={c} />
    <path d="M27.5 29Q50 24.5 72.5 29L72 35.5Q50 31.5 28 35.5Z" fill={s} />
    {stroke('M35 17Q42 14 48 14', 1.8, W, 0.3)}
  </>
);
/** Wearable pieces; `HEADWEAR_COVER[i]` says what they do to the hair. */
export const HEADWEAR: ((c: string, s: string) => ReactNode)[] = [
  () => null,
  beanie,
  (c, s) => <>{beanie(c, s)}<circle cx={50} cy={11} r={5.4} fill={W} stroke={s} strokeWidth={1} /></>, // bobble beanie
  (c, s) => <><path d="M27.5 33C26 22 36 17 50 17.5S74 22 72.5 33Q50 28 27.5 33Z" fill={c} /><path d="M30 33Q50 28 70 33Q69 38 50 36Q31 38 30 33Z" fill={s} /><circle cx={50} cy={17.8} r={2} fill={s} /></>, // driver cap
  (c, s) => <><path d="M31 31C30 20 38 14.5 50 14.5S70 20 69 31Z" fill={c} /><path d="M22 30.5Q50 26 78 30.5Q76 37 50 36Q24 37 22 30.5Z" fill={s} />{stroke('M31.5 26.5Q50 23.5 68.5 26.5', 2, W, 0.5)}</>, // bucket hat
  (c, s) => <><path d="M8 31.5Q50 22 92 31.5Q76 36.5 50 35Q24 36.5 8 31.5Z" fill={s} /><path d="M32 30C31 20 39 15 50 15S69 20 68 30Z" fill={c} />{stroke('M32.4 27.5Q50 24.5 67.6 27.5', 3, s, 0.8)}</>, // sun hat
  (c, s) => <><path d="M27 33C24 22 38 14 56 16C70 18 76 26 72 33C60 30 40 30 27 33Z" fill={c} /><circle cx={57} cy={14.6} r={2} fill={s} />{stroke('M32 28Q50 24 68 27', 1.4, s, 0.5)}</>, // beret
  (c, s) => <><path d="M32 24V32Q50 36 68 32V24Z" fill={s} /><path d="M12 21L50 10L88 21L50 32Z" fill={c} />{stroke('M50 21H79V30', 1.6, GOLD)}<circle cx={50} cy={21} r={1.7} fill={GOLD} />{stroke('M79 30V37', 2.6, GOLD)}</>, // graduation cap
  (c, s) => <><path d="M33 31V9Q50 6 67 9V31Z" fill={c} /><path d="M33 24.5H67V30H33Z" fill={s} /><path d="M24 31Q50 27 76 31Q50 36 24 31Z" fill={c} stroke={s} strokeWidth={1} /></>, // top hat
  (c, s) => <><path d="M34 30C34 17 41 13 50 16C59 13 66 17 66 30Z" fill={c} />{stroke('M34.4 27Q50 29.5 65.6 27', 3, s)}<path d="M12 29C14 36.5 30 38 50 35.5C70 38 86 36.5 88 29C78 36 66 33 64 29L36 29C34 33 22 36 12 29Z" fill={c} stroke={s} strokeWidth={1} strokeLinejoin="round" /></>, // cowboy hat
  (c, s) => <><path d="M31 32Q41 28 46 4Q50 1.5 53 5Q57 22 69 32Q50 27 31 32Z" fill={c} /><path d={star(49, 20, 3.2, 1.4)} fill={GOLD} /><path d="M16 33Q50 24 84 33Q50 38 16 33Z" fill={s} /></>, // wizard hat
  (c) => <><path d="M35 31L50 5L65 31Q50 34 35 31Z" fill={c} />{stroke('M42 20L57 26M38.6 27L61.4 32', 2.4, W, 0.6)}<circle cx={50} cy={5} r={3} fill={GOLD} /></>, // party hat
  (c) => <><path d="M31 30L32.5 12L41 21L50 9L59 21L67.5 12L69 30Q50 33.5 31 30Z" fill={GOLD} stroke={shade(GOLD, 0.8)} strokeWidth={1} strokeLinejoin="round" />{dots([[32.5, 12.6], [50, 9.8], [67.5, 12.6], [50, 26]], 2, c)}</>, // crown
  (c) => <>{stroke('M29.5 34.5Q50 27.5 70.5 34.5', 4.8, c)}{stroke('M31.5 33Q50 27 68.5 33', 1.2, W, 0.45)}</>, // headband
  (c, s) => <><path d="M27.5 34C26 21 37 14.5 50 14.5S74 21 72.5 34Q50 28.5 27.5 34Z" fill={c} />{dots([[38, 22], [48, 19], [58, 22], [43, 27], [55, 27], [64, 28], [34, 29]], 1.3, W)}<path d="M72 31L83 27L81 37Z" fill={c} /><path d="M72 31L82 36L76 40Z" fill={s} /></>, // bandana
  (c, s) => <><path d="M26.5 38C24 18 36 8 50 8S76 18 73.5 38Q50 30 26.5 38Z" fill={c} />{stroke('M28 33Q50 22 72 33M27 26Q50 14 73 26', 3.4, s, 0.55)}<circle cx={50} cy={26.5} r={2.6} fill={GOLD} stroke={shade(GOLD, 0.7)} strokeWidth={0.8} /></>, // turban
  (c, s) => HAIRS[5].front!(c, s), // head scarf
  (c, s) => <><path d={`M20 54C17 26 32 12 50 12S83 26 80 54C80 66 79 76 77 84H23C21 76 20 66 20 54Z${FACE_HOLE}`} fill={c} fillRule="evenodd" /><path d={FACE_HOLE} fill="none" stroke={s} strokeWidth={2.6} strokeOpacity={0.5} /></>, // hood
  (c, s) => (
    // ear flaps
    <>
      <path d="M28 31C26 19 37 12 50 12S74 19 72 31Z" fill={c} />
      <path d="M27.5 27.5Q50 23.5 72.5 27.5L72 33.5Q50 29.5 28 33.5Z" fill={s} />
      {duo(<><path d="M27 31Q24 35 25.5 46Q26 56 31 56Q35 55 34.5 44L33 31Z" fill={s} />{stroke('M28.5 56Q27.5 63 29 68', 1.6)}</>)}
    </>
  ),
];
export const HEADWEAR_COVER: Cover[] = [undefined, 'top', 'top', 'top', 'top', 'top', 'top', 'top', 'top', 'top', 'top', 'top', 'open', 'open', 'top', 'all', 'all', 'all', 'top'];

// ── earrings ────────────────────────────────────────────────────────────────
const lobes = (f: (x: number) => ReactNode) => [30, 70].map((x) => <g key={x}>{f(x)}</g>);
export const EARRINGS: (() => ReactNode)[] = [
  () => null,
  () => lobes((x) => <circle cx={x} cy={53.2} r={1.9} fill={GOLD} />),
  () => lobes((x) => <circle cx={x} cy={53.2} r={1.9} fill="#D5DAE3" />),
  () => lobes((x) => <circle cx={x} cy={56} r={3.4} fill="none" stroke={GOLD} strokeWidth={1.3} />),
  () => lobes((x) => <circle cx={x} cy={56} r={3.4} fill="none" stroke="#D5DAE3" strokeWidth={1.3} />),
  () => lobes((x) => <>{stroke(`M${x} 52.8V57`, 1, GOLD)}<circle cx={x} cy={59} r={2.2} fill="#FF7EB6" /></>),
  () => lobes((x) => <circle cx={x} cy={54} r={2.4} fill="#FFFDF5" stroke="#D9D2C0" strokeWidth={0.6} />),
  () => lobes((x) => <path d={star(x, 56, 3.4, 1.5)} fill={GOLD} />),
  () => lobes((x) => <path d={heart(x, 56.4, 2.4)} fill="#FF4F7B" />),
];

// ── accessories ─────────────────────────────────────────────────────────────
export const ACCESSORIES: ((c: string, s: string) => ReactNode)[] = [
  () => null,
  // headphones
  (c, s) => (
    <>
      {stroke('M28.5 48C26 14 74 14 71.5 48', 3.6, c)}
      <rect x={24.5} y={42} width={8} height={15} rx={4} fill={c} /><rect x={67.5} y={42} width={8} height={15} rx={4} fill={c} />
      <rect x={24.5} y={42} width={3.4} height={15} rx={1.7} fill={s} /><rect x={72.1} y={42} width={3.4} height={15} rx={1.7} fill={s} />
    </>
  ),
  // bow
  (c, s) => (
    <>
      <path d="M35 24L24 16.5Q22 24 24 31.5Z" fill={c} /><path d="M35 24L46 16.5Q48 24 46 31.5Z" fill={c} />
      <circle cx={35} cy={24} r={3.6} fill={s} />
    </>
  ),
  // cap
  (c, s) => (
    <>
      <path d="M28.5 37C27 22 38 15 50 15S73 22 71.5 37Z" fill={c} />
      <path d="M27 37Q50 33 79 38.5Q79 43 70 42Q50 39 27 41.5Z" fill={s} />
      <circle cx={50} cy={15.3} r={2.2} fill={s} />
    </>
  ),
  // earrings
  () => (
    <>
      {[30, 70].map((x) => (
        <g key={x}>
          <circle cx={x} cy={53} r={2.3} fill={GOLD} /><circle cx={x} cy={58} r={1.9} fill={GOLD} />
        </g>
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
  (c) => <path d={star(35, 28, 7, 3)} fill={c} stroke={W} strokeWidth={1.2} strokeLinejoin="round" />,
  // flower
  (c) => (
    <>
      {[0, 72, 144, 216, 288].map((a) => <circle key={a} cx={64 + 4.6 * Math.cos((a * Math.PI) / 180)} cy={26 + 4.6 * Math.sin((a * Math.PI) / 180)} r={3.6} fill={c} />)}
      <circle cx={64} cy={26} r={2.8} fill={GOLD} />
    </>
  ),
  // ── added after the first release ──
  // earmuffs
  (c, s) => (
    <>
      {stroke('M28.5 48C26 16 74 16 71.5 48', 3, s)}
      {duo(<><circle cx={27.5} cy={49} r={7} fill={c} /><circle cx={27.5} cy={49} r={4} fill={W} fillOpacity={0.25} /></>)}
    </>
  ),
  // cat ears
  (c) => duo(<><path d="M33 30L30 11Q40 13 46 22Z" fill={c} /><path d="M34.4 26L32.6 15.5Q38.5 17 42 22Z" fill={PINK} fillOpacity={0.7} /></>),
  // crossed hairpins
  (c) => duo(stroke('M31.5 33.5L40 27.5M32 28L40.5 34', 1.7, c)),
  // heart clip
  (c) => <path d={heart(35, 28, 4.4)} fill={c} stroke={W} strokeWidth={1} strokeLinejoin="round" />,
  // butterfly clip
  (c, s) => (
    <g transform="rotate(-20 64 27)">
      <ellipse cx={59.5} cy={27} rx={4.6} ry={3.4} fill={c} /><ellipse cx={68.5} cy={27} rx={4.6} ry={3.4} fill={c} />
      <ellipse cx={60.4} cy={27.4} rx={2} ry={1.5} fill={W} fillOpacity={0.4} /><ellipse cx={67.6} cy={27.4} rx={2} ry={1.5} fill={W} fillOpacity={0.4} />
      <rect x={63} y={24} width={2} height={6} rx={1} fill={s} />
    </g>
  ),
  // sparkles
  (c) => (
    <g fill={c} stroke={W} strokeWidth={0.8} strokeLinejoin="round">
      <path d={star(17, 33, 5, 2)} /><path d={star(85, 28, 4, 1.7)} /><path d={star(88, 58, 3.2, 1.4)} /><path d={star(13, 58, 3, 1.3)} />
    </g>
  ),
];
/** Accessories that sit on the crown: dropped while a hat is worn so two hats never stack. */
export const CROWN_ACCESSORIES = new Set([3, 8, 9]);
/** Accessories drawn in the chosen accessory colour (the rest have fixed colours). */
export const COLORED_ACCESSORIES = new Set([1, 2, 3, 6, 7, 8, 9, 10, 11, 12, 13]);
