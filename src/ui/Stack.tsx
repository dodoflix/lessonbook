import type { CSSProperties, ElementType, HTMLAttributes, ReactNode } from 'react';

import styles from './Stack.module.css';

/** Spacing-scale step (`--space-*`); `none` is 0. Layout components take these instead of raw pixels. */
export type Space = 'none' | '2xs' | 'xs' | 'xs2' | 'sm' | 'md' | 'lg' | 'xl' | 'xxl' | 'xxxl';
export type Align = 'start' | 'center' | 'end' | 'stretch' | 'baseline';
export type Justify = 'start' | 'center' | 'end' | 'between';

const ALIGN: Record<Align, string> = { start: 'flex-start', center: 'center', end: 'flex-end', stretch: 'stretch', baseline: 'baseline' };
const JUSTIFY: Record<Justify, string> = { start: 'flex-start', center: 'center', end: 'flex-end', between: 'space-between' };
export const space = (s: Space | undefined) => (s === undefined ? undefined : s === 'none' ? 0 : `var(--space-${s})`);

/** Props every layout box shares. No `className` / `style`: spacing and alignment come only from these. */
export interface BoxProps extends Omit<HTMLAttributes<HTMLElement>, 'className' | 'style'> {
  /** Element to render (`ul`, `section`, `label`, `a`…): semantics only, the look is the same. */
  as?: ElementType;
  children?: ReactNode;
  /** Gap between children. */
  gap?: Space;
  align?: Align;
  justify?: Justify;
  /** Padding on all sides, or per axis (`padX` / `padY` win over `pad`). */
  pad?: Space;
  padX?: Space;
  padY?: Space;
  /** Take the space left by siblings in a Row/Stack (`flex: 1 1 0`, may shrink below content). */
  grow?: boolean;
  /** Never shrink or grow in a Row/Stack (`flex: none`): icons, avatars, buttons. */
  fixed?: boolean;
  /** Align itself within the parent, overriding the parent's `align`. */
  self?: Align;
  /** Cap the width at a token (`reading` 720, `dashboard` 1080, `field` 160 for short inputs such as a duration). */
  maxWidth?: 'field' | 'reading' | 'dashboard';
}

const MAX = { field: '160px', reading: 'var(--max-readable)', dashboard: 'var(--max-wide)' } as const;

function box(p: Pick<BoxProps, 'gap' | 'align' | 'justify' | 'pad' | 'padX' | 'padY' | 'grow' | 'fixed' | 'self' | 'maxWidth'>, defaults: { gap: Space; align: Align }): CSSProperties {
  return {
    gap: space(p.gap ?? defaults.gap),
    alignItems: ALIGN[p.align ?? defaults.align],
    justifyContent: p.justify && JUSTIFY[p.justify],
    padding: space(p.pad),
    paddingInline: space(p.padX),
    paddingBlock: space(p.padY),
    flex: p.grow ? '1 1 0' : p.fixed ? 'none' : undefined,
    alignSelf: p.self && ALIGN[p.self],
    maxWidth: p.maxWidth && MAX[p.maxWidth],
  };
}

/** Vertical flow with a gap from the spacing scale. Children stretch by default. `padTop` / `padBottom` pad one edge only (the space under a page header or after an inline form, where `padY` would pad both). */
export function Stack({ as: El = 'div', gap, align, justify, pad, padX, padY, padTop, padBottom, grow, fixed, self, maxWidth, ...rest }: BoxProps & { padTop?: Space; padBottom?: Space }) {
  // Only set longhands are emitted: React clears an undefined one with `style[prop] = ''`, which also removes the matching part of an earlier `padding` / `paddingBlock` / `gap` shorthand.
  const edges = { ...(padTop !== undefined && { paddingBlockStart: space(padTop) }), ...(padBottom !== undefined && { paddingBlockEnd: space(padBottom) }) };
  return <El className={styles.stack} style={{ ...box({ gap, align, justify, pad, padX, padY, grow, fixed, self, maxWidth }, { gap: 'md', align: 'stretch' }), ...edges }} {...rest} />;
}

/** Horizontal flow, vertically centred by default. `wrap` lets it break onto lines. A `<Fill />` child pushes the rest to the end. */
export function Row({ as: El = 'div', wrap, gap, align, justify, pad, padX, padY, grow, fixed, self, maxWidth, minHeight, ...rest }: BoxProps & { wrap?: boolean; /** Reserve a control (`control` 44), field (`field` 48) or large (`lg` 54) row height, so swapping one control for another never shifts the layout. */ minHeight?: 'control' | 'field' | 'lg' }) {
  return <El className={wrap ? `${styles.row} ${styles.wrap}` : styles.row} style={{ ...box({ gap, align, justify, pad, padX, padY, grow, fixed, self, maxWidth }, { gap: 'sm', align: 'center' }), minHeight: minHeight && `var(--${{ control: 'control-h', field: 'field-h', lg: 'control-lg' }[minHeight]})` }} {...rest} />;
}

/** The flexible child of a Row: takes the remaining width and may shrink (text columns, search inputs). Its own children stack with no gap; empty it is a spring. */
export function Fill({ gap = 'none', ...rest }: BoxProps) {
  return <Stack gap={gap} grow {...rest} />;
}

/** Equal columns (`columns`) or as many columns as fit (`min` px per column, default 160): one column on a phone, more as room grows. */
export function Grid({ as: El = 'div', columns, min = 160, gap, columnGap, align, pad, padX, padY, grow, self, maxWidth, ...rest }: Omit<BoxProps, 'justify' | 'fixed'> & { columns?: number; min?: number; /** Space between columns only, overriding `gap` there (rows keep `gap`). */ columnGap?: Space }) {
  const cols = columns ? `repeat(${columns}, minmax(0, 1fr))` : `repeat(auto-fit, minmax(min(${min}px, 100%), 1fr))`;
  return <El className={styles.grid} style={{ ...box({ gap, align, pad, padX, padY, grow, self, maxWidth }, { gap: 'md', align: 'stretch' }), ...(columnGap !== undefined && { columnGap: space(columnGap) }), gridTemplateColumns: cols }} {...rest} />;
}

/** Centres its content on both axes; `fill` takes all the room of its parent (empty panes, full-page states). */
export function Center({ as: El = 'div', fill, gap, pad, padX, padY, ...rest }: Omit<BoxProps, 'align' | 'justify' | 'grow' | 'fixed' | 'self' | 'maxWidth'> & { fill?: boolean }) {
  return <El className={fill ? `${styles.center} ${styles.fill}` : styles.center} style={box({ gap, pad, padX, padY }, { gap: 'md', align: 'center' })} {...rest} />;
}

/** Caps the content at a reading or dashboard width (same tokens as `Screen`'s `width`). */
export function Container({ as: El = 'div', width = 'reading', children }: { as?: ElementType; width?: 'reading' | 'dashboard'; children: ReactNode }) {
  return <El className={styles.container} style={{ maxWidth: MAX[width] }}>{children}</El>;
}
