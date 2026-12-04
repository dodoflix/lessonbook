/**
 * Lessonbook visual tokens — "sunny classroom".
 * Calm neutral surfaces (soft warm off-white / soft charcoal). Color lives in a friendly hue per app
 * section (Today orange, Calendar teal, Students pink, Earnings green, Settings blue): inside a section
 * `c.accent` (buttons, selected chips, links, focus) IS that section's hue, so every primitive follows it.
 * Outside any section (onboarding) the accent is neutral ink. Brand moments use a multicolor rainbow.
 * Baloo 2 display face for headings, Nunito for text (both cover Turkish). Every text pair is ≥ 4.5:1.
 */
import { createContext, type ReactNode, use, useSyncExternalStore, createElement } from 'react';
import { Platform, type TextStyle, useColorScheme, useWindowDimensions, type ViewStyle } from 'react-native';

import { useRouteSection } from './routeSection';

const IOS = Platform.OS === 'ios';

const lightColors = {
  bg: '#FAF7F2', // soft warm off-white
  surface: '#FFFFFF', // raised card
  surfaceAlt: '#F1EDE6', // inset fields, chips, hover
  border: '#E8E2D8',
  borderStrong: '#D6CEC0',
  text: '#2B2A33', // soft ink
  muted: '#5F5B66', // secondary text
  faint: '#6C6872', // placeholders, disabled
  accent: '#2B2A33', // overridden per section
  accentText: '#FFFFFF', // text on accent
  accentSoft: '#ECE8E0', // selected chip / highlight
  success: '#167A4A',
  successSoft: '#DDF3E7',
  warning: '#8F4E00',
  warningSoft: '#FBEED2',
  danger: '#BE2F28',
  dangerSoft: '#FBE4E1',
  overlay: 'rgba(36,32,28,0.38)',
  shadow: 'rgba(60,50,40,0.13)',
  sun: '#FFC83D', // celebration yellow (decor only, never text)
};

export type Colors = typeof lightColors;

const darkColors: Colors = {
  bg: '#1C1B1F', // soft charcoal
  surface: '#26252A',
  surfaceAlt: '#323036',
  border: '#37353C',
  borderStrong: '#4C4954',
  text: '#ECE9F0',
  muted: '#B5B1BD',
  faint: '#9A96A3',
  accent: '#ECE9F0',
  accentText: '#1C1B1F',
  accentSoft: '#3A3841',
  success: '#6BD9A0',
  successSoft: '#1D3329',
  warning: '#F2BE6A',
  warningSoft: '#3A2E19',
  danger: '#F59A90',
  dangerSoft: '#43232A',
  overlay: 'rgba(8,8,10,0.62)',
  shadow: 'rgba(0,0,0,0.5)',
  sun: '#FFD25F',
};

/** Hue per app section. fg = text-safe ink and button fill, bg = soft wash, solid = vivid decorative fill, ink = text on solid. */
export interface SectionHue { fg: string; bg: string; solid: string; ink: string }
export type SectionKey = 'today' | 'calendar' | 'students' | 'money' | 'settings';

const SECTIONS = {
  light: {
    today: { fg: '#B83A0A', bg: '#FFEDD5', solid: '#FF8A3D', ink: '#2B2A33' },
    calendar: { fg: '#0F766E', bg: '#D5F5F0', solid: '#2BC4B4', ink: '#2B2A33' },
    students: { fg: '#BE185D', bg: '#FCE7F3', solid: '#FF5FA2', ink: '#2B2A33' },
    money: { fg: '#137536', bg: '#DCFCE7', solid: '#2FCB82', ink: '#2B2A33' },
    settings: { fg: '#1D4ED8', bg: '#DBEAFE', solid: '#4C9AFF', ink: '#2B2A33' },
  },
  dark: {
    today: { fg: '#FDBA74', bg: '#4A2A18', solid: '#FF8A3D', ink: '#1C1B1F' },
    calendar: { fg: '#5EEAD4', bg: '#12403C', solid: '#2BC4B4', ink: '#1C1B1F' },
    students: { fg: '#F9A8D4', bg: '#4A1F38', solid: '#FF5FA2', ink: '#1C1B1F' },
    money: { fg: '#86EFAC', bg: '#17402A', solid: '#2FCB82', ink: '#1C1B1F' },
    settings: { fg: '#93C5FD', bg: '#1E3358', solid: '#4C9AFF', ink: '#1C1B1F' },
  },
} satisfies Record<'light' | 'dark', Record<SectionKey, SectionHue>>;

/** Brand rainbow, used only for brand moments (log button ring, confetti). */
export const RAINBOW = ['#FF6B6B', '#FFA24C', '#FFD23F', '#46D39A', '#3FB6E8', '#7C8CFF', '#E66BD8'] as const;

/** iOS: Apple's grouped-list neutrals (systemGroupedBackground / secondarySystemGroupedBackground / fills / separators), contrast-checked against the text colors. */
const IOS_LIGHT: Partial<Colors> = {
  bg: '#F2F2F7',
  surface: '#FFFFFF',
  surfaceAlt: '#EBEBF0',
  border: '#D1D1D6',
  borderStrong: '#AEAEB2',
  text: '#000000',
  muted: '#5C5C61',
  faint: '#6C6C70',
  accent: '#000000',
  accentSoft: '#E5E5EA',
  overlay: 'rgba(0,0,0,0.3)',
};
const IOS_DARK: Partial<Colors> = {
  bg: '#000000',
  surface: '#1C1C1E',
  surfaceAlt: '#2C2C2E',
  border: '#38383A',
  borderStrong: '#48484A',
  text: '#FFFFFF',
  muted: '#AEAEB2',
  faint: '#98989D',
  accent: '#FFFFFF',
  accentText: '#000000',
  accentSoft: '#3A3A3C',
  overlay: 'rgba(0,0,0,0.5)',
};

const THEMED: Record<'light' | 'dark', Record<SectionKey | 'ink', Colors>> = {
  light: build(IOS ? { ...lightColors, ...IOS_LIGHT } : lightColors, SECTIONS.light),
  dark: build(IOS ? { ...darkColors, ...IOS_DARK } : darkColors, SECTIONS.dark),
};

function build(base: Colors, hues: Record<SectionKey, SectionHue>): Record<SectionKey | 'ink', Colors> {
  const out = { ink: base } as Record<SectionKey | 'ink', Colors>;
  for (const k of Object.keys(hues) as SectionKey[]) {
    const h = hues[k];
    out[k] = { ...base, accent: h.fg, accentSoft: h.bg, accentText: base.accentText };
  }
  return out;
}

// ---- active section: context for the screen tree, plus a module store so sheets (opened from a screen)
// ---- inherit the last section the user was in.
const SectionContext = createContext<SectionKey | null>(null);

export function SectionProvider({ section, children }: { section: SectionKey; children: ReactNode }) {
  return createElement(SectionContext, { value: section }, children);
}

let lastSection: SectionKey | null = null;
const listeners = new Set<() => void>();
const subscribe = (fn: () => void) => {
  listeners.add(fn);
  return () => void listeners.delete(fn);
};
const getLast = () => lastSection;

/** Remember which section is on screen; sheets and web focus rings follow it. */
export function setActiveSection(k: SectionKey) {
  if (lastSection === k) return;
  lastSection = k;
  if (Platform.OS === 'web' && typeof document !== 'undefined') {
    const r = document.documentElement.style;
    r.setProperty('--accent', SECTIONS.light[k].fg);
    r.setProperty('--accent-dark', SECTIONS.dark[k].fg);
    r.setProperty('--select', SECTIONS.light[k].bg);
    r.setProperty('--select-dark', SECTIONS.dark[k].bg);
  }
  listeners.forEach((fn) => fn());
}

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

/** Layered, offset soft shadows (warm-tinted in light mode). */
export interface Shadows { card: ViewStyle; raised: ViewStyle; float: ViewStyle }

function makeShadows(dark: boolean): Shadows {
  const k = dark ? '0,0,0' : '60,50,40';
  const [a, b, c] = dark ? [0.28, 0.36, 0.5] : [0.06, 0.1, 0.18];
  return {
    // Inset-grouped lists are flat on iOS: separation comes from the surface color, not a shadow.
    card: IOS ? {} : { boxShadow: `0 1px 2px rgba(${k},${a}), 0 6px 16px rgba(${k},${a})` },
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

/**
 * Type scale. Web/Android: `display`/`title`/`heading` are the rounded Baloo face, the rest is Nunito.
 * iOS: SF Pro Rounded (`ui-rounded`) for display/title/heading, SF Pro (system) for the rest, sized like Apple's text styles.
 */
export const type: Record<'display' | 'title' | 'heading' | 'body' | 'bodyStrong' | 'label' | 'small' | 'caption' | 'number', TextStyle> = IOS
  ? {
      display: { fontFamily: 'ui-rounded', fontWeight: '700', fontSize: 34, lineHeight: 41, letterSpacing: 0.3 },
      title: { fontFamily: 'ui-rounded', fontWeight: '700', fontSize: 28, lineHeight: 34, letterSpacing: 0.3 },
      heading: { fontFamily: 'ui-rounded', fontWeight: '600', fontSize: 20, lineHeight: 25 },
      body: { fontWeight: '400', fontSize: 17, lineHeight: 22 },
      bodyStrong: { fontWeight: '600', fontSize: 17, lineHeight: 22 },
      label: { fontWeight: '600', fontSize: 15, lineHeight: 20 },
      small: { fontWeight: '400', fontSize: 13, lineHeight: 18 },
      caption: { fontWeight: '600', fontSize: 11, lineHeight: 13, letterSpacing: 0.1 },
      number: { fontVariant: ['tabular-nums'] },
    }
  : {
      display: { fontFamily: fonts.display, fontSize: 36, lineHeight: 44, letterSpacing: -0.3 },
      title: { fontFamily: fonts.display, fontSize: 28, lineHeight: 36, letterSpacing: -0.2 },
      heading: { fontFamily: fonts.displaySemi, fontSize: 20, lineHeight: 28 },
      body: { fontFamily: fonts.body, fontSize: 16, lineHeight: 23 },
      bodyStrong: { fontFamily: fonts.bodyBold, fontSize: 16, lineHeight: 23 },
      label: { fontFamily: fonts.bodyBold, fontSize: 14, lineHeight: 19 },
      small: { fontFamily: fonts.body, fontSize: 13.5, lineHeight: 19 },
      caption: { fontFamily: fonts.bodyBold, fontSize: 12, lineHeight: 16, letterSpacing: 0.2 },
      number: { fontVariant: ['tabular-nums'] },
    };

export type TypeVariant = keyof typeof type;

export interface Theme {
  dark: boolean;
  c: Colors;
  palette: (typeof PALETTE)['light'];
  sections: Record<SectionKey, SectionHue>;
  shadows: Shadows;
  /** Section whose hue `c.accent` currently follows; null = neutral ink. */
  section: SectionKey | null;
}

const LIGHT_SHADOWS = makeShadows(false);
const DARK_SHADOWS = makeShadows(true);

export function useTheme(): Theme {
  const dark = useColorScheme() === 'dark';
  const ctx = use(SectionContext);
  const last = useSyncExternalStore(subscribe, getLast, getLast);
  // iOS native tabs render the route files directly (no JS provider around them): the route's own tab decides.
  const routed = useRouteSection();
  const key = ctx ?? routed ?? last ?? 'ink';
  return {
    dark,
    c: THEMED[dark ? 'dark' : 'light'][key],
    palette: dark ? PALETTE.dark : PALETTE.light,
    sections: dark ? SECTIONS.dark : SECTIONS.light,
    shadows: dark ? DARK_SHADOWS : LIGHT_SHADOWS,
    section: key === 'ink' ? null : key,
  };
}

/** Breakpoints: phone < 768 ≤ tablet (sidebar) < 1100 ≤ desktop. `split` (≥ 1000): list + detail side by side beside the sidebar; narrower tablets (iPad portrait) push the detail instead. */
export function useLayout() {
  const { width, height } = useWindowDimensions();
  return { width, height, wide: width >= 768, split: width >= 1000, desktop: width >= 1100 };
}

export const MAX_READABLE = 720;
