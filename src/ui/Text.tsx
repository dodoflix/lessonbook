import type { CSSProperties, ElementType, HTMLAttributes } from 'react';

import styles from './Text.module.css';

export type TypeVariant = 'display' | 'title' | 'heading' | 'body' | 'bodyStrong' | 'label' | 'small' | 'caption' | 'number' | 'stat' | 'statLg';
export type Tone = 'muted' | 'faint' | 'accent' | 'danger' | 'success' | 'warning';

const ELEMENT: Partial<Record<TypeVariant, ElementType>> = { heading: 'h2' };

export interface TextProps extends HTMLAttributes<HTMLElement> {
  variant?: TypeVariant;
  /** Semantic colour from the tokens; default ink. */
  tone?: Tone;
  /** Any CSS colour (prefer `tone` or a token like `var(--muted)`). */
  color?: string;
  tabular?: boolean;
  center?: boolean;
  /** Clamp to this many lines with an ellipsis (legacy `numberOfLines`). */
  lines?: number;
  /** Override the element (default: h2 for heading, span otherwise). */
  as?: ElementType;
}

const cx = (...c: (string | false | undefined)[]) => c.filter(Boolean).join(' ');

export function Text({ variant = 'body', tone, color, tabular, center, lines, as, className, style, ...rest }: TextProps) {
  const El = as ?? ELEMENT[variant] ?? 'span';
  const s: CSSProperties | undefined = color || lines ? { ...(color && { color }), ...(lines && ({ '--lines': lines } as CSSProperties)), ...style } : style;
  return <El className={cx(styles.text, styles[variant], tone && styles[tone], tabular && styles.tabular, center && styles.center, !!lines && styles.clamp, className)} style={s} {...rest} />;
}
