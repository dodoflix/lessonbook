/**
 * Lessonbook visual tokens — "sunny classroom".
 * Warm cream (light) / cozy aubergine (dark) base, one violet brand accent for actions, and a friendly
 * hue per app section (Today orange, Calendar teal, Students pink, Earnings green, Settings blue). Baloo 2 display
 * face for headings, Nunito for text (both cover Turkish). Every text pair is ≥ 4.5:1.
 */
import { type TextStyle, useColorScheme, useWindowDimensions, type ViewStyle } from 'react-native';

const lightColors = {
  bg: '#FFF7EC', // warm cream
  surface: '#FFFFFF', // raised card
  surfaceAlt: '#F7EBDA', // inset fields, chips, hover
  border: '#EBDDC8',
  borderStrong: '#D8C6AA',
  text: '#2A1F3D', // plum ink
  muted: '#5E5075', // secondary text
  faint: '#6F6286', // placeholders, disabled
  accent: '#6240E8', // brand violet
  accentText: '#FFFFFF', // text on accent
  accentSoft: '#EDE7FF', // selected chip / highlight
  success: '#167A4A',
  successSoft: '#D9F7E6',
  warning: '#8F4E00',
  warningSoft: '#FFF0CC',
  danger: '#BE2F28',
  dangerSoft: '#FFE1DD',
  overlay: 'rgba(42,31,61,0.42)',
  shadow: 'rgba(70,40,120,0.14)',
  sun: '#FFC83D', // celebration yellow (decor only, never text)
};

export type Colors = typeof lightColors;

const darkColors: Colors = {
  bg: '#17122B',
  surface: '#221B3D',
  surfaceAlt: '#2E2650',
  border: '#3A3160',
  borderStrong: '#52468A',
  text: '#F6F1FF',
  muted: '#BDB2D6',
  faint: '#9A8FB8',
  accent: '#A58BFF',
  accentText: '#170F33',
  accentSoft: '#352A66',
  success: '#5FE0A0',
  successSoft: '#17382C',
  warning: '#FFC15C',
  warningSoft: '#3E2E10',
  danger: '#FF8F85',
  dangerSoft: '#4A1E24',
  overlay: 'rgba(8,4,20,0.62)',
  shadow: 'rgba(0,0,0,0.5)',
  sun: '#FFD25F',
};

/** Hue per app section. fg = text-safe ink, bg = soft wash, solid = vivid fill, ink = text on solid. */
export interface SectionHue { fg: string; bg: string; solid: string; ink: string }
export type SectionKey = 'today' | 'calendar' | 'students' | 'money' | 'settings';

const SECTIONS = {
  light: {
    today: { fg: '#B54708', bg: '#FFEBD6', solid: '#FF8A3D', ink: '#2A1F3D' },
    calendar: { fg: '#0B766E', bg: '#D4F5F0', solid: '#2BC4B4', ink: '#2A1F3D' },
    students: { fg: '#B4236B', bg: '#FFE3F0', solid: '#FF5FA2', ink: '#2A1F3D' },
    money: { fg: '#12744A', bg: '#D9F7E6', solid: '#2FCB82', ink: '#2A1F3D' },
    settings: { fg: '#1F5FBF', bg: '#DDEBFF', solid: '#4C9AFF', ink: '#2A1F3D' },
  },
  dark: {
    today: { fg: '#FFB27A', bg: '#47281A', solid: '#FF8A3D', ink: '#170F33' },
    calendar: { fg: '#5FE0D2', bg: '#10383A', solid: '#2BC4B4', ink: '#170F33' },
    students: { fg: '#FF9CC8', bg: '#4A1F3A', solid: '#FF5FA2', ink: '#170F33' },
    money: { fg: '#6BE3A8', bg: '#173A2C', solid: '#2FCB82', ink: '#170F33' },
    settings: { fg: '#8CBBFF', bg: '#1B2F54', solid: '#4C9AFF', ink: '#170F33' },
  },
} satisfies Record<'light' | 'dark', Record<SectionKey, SectionHue>>;

/** Student/group identity colors; index stored in `color`. Each has ink (fg) and wash (bg) per scheme. */
export const PALETTE = {
  light: [
    { fg: '#5B3BD6', bg: '#ECE6FF' }, // violet
    { fg: '#B54708', bg: '#FFEBD6' }, // orange
    { fg: '#B4236B', bg: '#FFE3F0' }, // pink
    { fg: '#12744A', bg: '#D9F7E6' }, // green
    { fg: '#1F5FBF', bg: '#DDEBFF' }, // blue
    { fg: '#8A5A00', bg: '#FFF1C2' }, // sun
    { fg: '#0B766E', bg: '#D4F5F0' }, // teal
    { fg: '#B42318', bg: '#FFE1DD' }, // red
  ],
  dark: [
    { fg: '#BCA9FF', bg: '#30266A' },
    { fg: '#FFB27A', bg: '#47281A' },
    { fg: '#FF9CC8', bg: '#4A1F3A' },
    { fg: '#6BE3A8', bg: '#173A2C' },
    { fg: '#8CBBFF', bg: '#1B2F54' },
    { fg: '#FFD866', bg: '#40330F' },
    { fg: '#5FE0D2', bg: '#10383A' },
    { fg: '#FF9A8F', bg: '#4A1E24' },
  ],
};

export const space = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24, xxl: 32, xxxl: 48 } as const;
export const radius = { sm: 10, md: 16, lg: 24, xl: 32, pill: 999 } as const;

/** Layered, offset soft shadows (violet-tinted in light mode). */
export interface Shadows { card: ViewStyle; raised: ViewStyle; float: ViewStyle }

function makeShadows(dark: boolean): Shadows {
  const k = dark ? '0,0,0' : '70,40,120';
  const [a, b, c] = dark ? [0.28, 0.36, 0.5] : [0.06, 0.1, 0.18];
  return {
    card: { boxShadow: `0 1px 2px rgba(${k},${a}), 0 6px 16px rgba(${k},${a})` },
    raised: { boxShadow: `0 2px 4px rgba(${k},${a}), 0 10px 24px rgba(${k},${b})` },
    float: { boxShadow: `0 4px 8px rgba(${k},${a}), 0 20px 48px rgba(${k},${c})` },
  };
}

export const fonts = {
  display: 'Baloo2_700Bold',
  displaySemi: 'Baloo2_600SemiBold',
  body: 'Nunito_500Medium',
  bodyBold: 'Nunito_700Bold',
  bodyItalic: 'Nunito_500Medium_Italic',
};

/** Type scale. `display`/`title`/`heading` are the rounded display face; the rest is Nunito. */
export const type = {
  display: { fontFamily: fonts.display, fontSize: 36, lineHeight: 44, letterSpacing: -0.3 },
  title: { fontFamily: fonts.display, fontSize: 28, lineHeight: 36, letterSpacing: -0.2 },
  heading: { fontFamily: fonts.displaySemi, fontSize: 20, lineHeight: 28 },
  body: { fontFamily: fonts.body, fontSize: 16, lineHeight: 23 },
  bodyStrong: { fontFamily: fonts.bodyBold, fontSize: 16, lineHeight: 23 },
  label: { fontFamily: fonts.bodyBold, fontSize: 14, lineHeight: 19 },
  small: { fontFamily: fonts.body, fontSize: 13.5, lineHeight: 19 },
  caption: { fontFamily: fonts.bodyBold, fontSize: 12, lineHeight: 16, letterSpacing: 0.2 },
  number: { fontVariant: ['tabular-nums'] },
} satisfies Record<string, TextStyle>;

export type TypeVariant = keyof typeof type;

export interface Theme {
  dark: boolean;
  c: Colors;
  palette: (typeof PALETTE)['light'];
  sections: Record<SectionKey, SectionHue>;
  shadows: Shadows;
}

const LIGHT_SHADOWS = makeShadows(false);
const DARK_SHADOWS = makeShadows(true);

export function useTheme(): Theme {
  const dark = useColorScheme() === 'dark';
  return {
    dark,
    c: dark ? darkColors : lightColors,
    palette: dark ? PALETTE.dark : PALETTE.light,
    sections: dark ? SECTIONS.dark : SECTIONS.light,
    shadows: dark ? DARK_SHADOWS : LIGHT_SHADOWS,
  };
}

/** Breakpoints: phone < 768 ≤ tablet (sidebar + split views) < 1100 ≤ desktop. */
export function useLayout() {
  const { width, height } = useWindowDimensions();
  return { width, height, wide: width >= 768, desktop: width >= 1100 };
}

export const MAX_READABLE = 720;
