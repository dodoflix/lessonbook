/**
 * Lessonbook visual tokens — "calm paper notebook".
 * Warm paper surfaces, ink text, one teal accent, Newsreader serif for headings,
 * platform sans for UI text, tabular numerals for anything countable.
 */
import { Platform, type TextStyle, useColorScheme, useWindowDimensions } from 'react-native';

const lightColors = {
  bg: '#F7F4EE', // paper
  surface: '#FFFDF9', // raised sheet / card
  surfaceAlt: '#EFEBE3', // inset fields, chips, hover
  border: '#E2DCD1',
  borderStrong: '#CFC7B8',
  text: '#22201C', // ink
  muted: '#6B655C', // secondary text (≥4.5:1 on bg)
  faint: '#8F887C', // placeholders, disabled (large/aux only)
  accent: '#1F6F6B', // teal ink
  accentText: '#FFFFFF', // text on accent
  accentSoft: '#DCEDEA', // selected chip / today highlight
  success: '#2F7D4F',
  successSoft: '#E0F0E5',
  warning: '#9A5B12',
  warningSoft: '#F7EAD7',
  danger: '#B3412E',
  dangerSoft: '#F6E1DC',
  overlay: 'rgba(34,32,28,0.32)',
  shadow: 'rgba(60,48,30,0.10)',
};

export type Colors = typeof lightColors;

const darkColors: Colors = {
  bg: '#161513',
  surface: '#1F1D1A',
  surfaceAlt: '#2A2723',
  border: '#34302A',
  borderStrong: '#4A443B',
  text: '#EEE9E0',
  muted: '#A39C90',
  faint: '#7D776C',
  accent: '#5FB8B0',
  accentText: '#0E1A19',
  accentSoft: '#1F3634',
  success: '#6BC08A',
  successSoft: '#1D3326',
  warning: '#E0A458',
  warningSoft: '#3A2C18',
  danger: '#E58A78',
  dangerSoft: '#3D221D',
  overlay: 'rgba(0,0,0,0.5)',
  shadow: 'rgba(0,0,0,0.4)',
};

/** Student/group identity colors; index stored in `color`. Each has ink (fg) and wash (bg) per scheme. */
export const PALETTE = {
  light: [
    { fg: '#1F6F6B', bg: '#DCEDEA' },
    { fg: '#8A4B2A', bg: '#F3E3D6' },
    { fg: '#5A4E9A', bg: '#E6E2F4' },
    { fg: '#2F6B3A', bg: '#DFEEDC' },
    { fg: '#9A3B55', bg: '#F5DFE5' },
    { fg: '#2B5C8A', bg: '#DCE7F2' },
    { fg: '#7A6312', bg: '#F1EACB' },
    { fg: '#5B5B57', bg: '#E8E6E1' },
  ],
  dark: [
    { fg: '#7FCBC3', bg: '#1F3634' },
    { fg: '#E3A982', bg: '#3A2A20' },
    { fg: '#B3A9EC', bg: '#2C2840' },
    { fg: '#94CF9C', bg: '#203325' },
    { fg: '#EC9AB0', bg: '#3D2229' },
    { fg: '#8DB9E6', bg: '#1E2C3B' },
    { fg: '#DCC36A', bg: '#363018' },
    { fg: '#BDBAB2', bg: '#2E2D2A' },
  ],
};

export const space = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24, xxl: 32, xxxl: 48 } as const;
export const radius = { sm: 8, md: 12, lg: 16, pill: 999 } as const;

export const fonts = {
  serif: 'Newsreader_500Medium',
  serifBold: 'Newsreader_600SemiBold',
  serifItalic: 'Newsreader_400Regular_Italic',
  sans: Platform.select({ web: 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif', default: undefined }),
};

/** Type scale. `display`/`title`/`heading` are serif; the rest is platform sans. */
export const type = {
  display: { fontFamily: fonts.serif, fontSize: 34, lineHeight: 40, letterSpacing: -0.5 },
  title: { fontFamily: fonts.serif, fontSize: 26, lineHeight: 32, letterSpacing: -0.3 },
  heading: { fontFamily: fonts.serifBold, fontSize: 19, lineHeight: 24 },
  body: { fontFamily: fonts.sans, fontSize: 16, lineHeight: 22 },
  bodyStrong: { fontFamily: fonts.sans, fontSize: 16, lineHeight: 22, fontWeight: '600' },
  label: { fontFamily: fonts.sans, fontSize: 14, lineHeight: 18, fontWeight: '500' },
  small: { fontFamily: fonts.sans, fontSize: 13, lineHeight: 18 },
  caption: { fontFamily: fonts.sans, fontSize: 12, lineHeight: 16, fontWeight: '500', letterSpacing: 0.2 },
  number: { fontFamily: fonts.sans, fontVariant: ['tabular-nums'] },
} satisfies Record<string, TextStyle>;

export type TypeVariant = keyof typeof type;

export interface Theme {
  dark: boolean;
  c: Colors;
  palette: (typeof PALETTE)['light'];
}

export function useTheme(): Theme {
  const dark = useColorScheme() === 'dark';
  return { dark, c: dark ? darkColors : lightColors, palette: dark ? PALETTE.dark : PALETTE.light };
}

/** Breakpoints: phone < 768 ≤ tablet (sidebar + split views) < 1100 ≤ desktop. */
export function useLayout() {
  const { width, height } = useWindowDimensions();
  return { width, height, wide: width >= 768, desktop: width >= 1100 };
}

export const MAX_READABLE = 720;
