import type { CSSProperties, ElementType, HTMLAttributes } from 'react';

import styles from './Text.module.css';

export type TypeVariant = 'display' | 'title' | 'pageTitle' | 'heading' | 'body' | 'bodyStrong' | 'label' | 'small' | 'caption' | 'number' | 'stat' | 'statLg';
export type Tone = 'muted' | 'faint' | 'accent' | 'danger' | 'success' | 'warning' | 'inherit' | 'identity' | 'done';

const ELEMENT: Partial<Record<TypeVariant, ElementType>> = { heading: 'h2' };

export interface TextProps extends Omit<HTMLAttributes<HTMLElement>, 'className' | 'style' | 'color'> {
  variant?: TypeVariant;
  /** Semantic colour from the tokens; default ink. `inherit` takes the parent's colour (selected chips, tinted tiles), `identity` the person's hue (inside a `Card color`), `done` is the contrast-safe green for a completed item's text. */
  tone?: Tone;
  tabular?: boolean;
  center?: boolean;
  /** Line-through (cancelled things). */
  strike?: boolean;
  italic?: boolean;
  /** Break long unbroken strings (names, emails, URLs) instead of widening the layout. */
  breakAnywhere?: boolean;
  /** Clamp to this many lines with an ellipsis (legacy `numberOfLines`). */
  lines?: number;
  /** Override the element (default: h2 for heading, span otherwise). */
  as?: ElementType;
}

const cx = (...c: (string | false | undefined)[]) => c.filter(Boolean).join(' ');

export function Text({ variant = 'body', tone, tabular, center, strike, italic, breakAnywhere, lines, as, ...rest }: TextProps) {
  const El = as ?? ELEMENT[variant] ?? 'span';
  return <El className={cx(styles.text, styles[variant], tone && styles[tone], tabular && styles.tabular, center && styles.center, strike && styles.strike, italic && styles.italic, breakAnywhere && styles.anywhere, !!lines && styles.clamp)} style={lines ? ({ '--lines': lines } as CSSProperties) : undefined} {...rest} />;
}
