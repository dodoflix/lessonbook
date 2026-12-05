import type { CSSProperties, ElementType, HTMLAttributes, ReactNode } from 'react';

import { Icon, type IconName } from './Icon';
import { identity } from './identity';
import styles from './Section.module.css';
import type { SectionKey } from './sections';
import { Text } from './Text';

/** Rounded tile with an icon in a section hue (or the current accent). */
export function IconBadge({ icon, tint, size = 40 }: { icon: IconName; tint?: SectionKey; size?: number }) {
  return (
    <span className={styles.badge} data-section={tint} style={{ width: size, height: size, borderRadius: size * 0.36 } as CSSProperties} aria-hidden>
      <Icon name={icon} size={size * 0.5} />
    </span>
  );
}

/** Titled group of content. Space above > space below the heading. */
export function Section({
  title,
  action,
  children,
  icon,
  tint,
  tall,
}: {
  title?: string;
  action?: ReactNode;
  children: ReactNode;
  /** Optional badge before the title, in the section's hue. */
  icon?: IconName;
  tint?: SectionKey;
  /** Heading row at control height (44px), so side-by-side sections with and without an action button start level. */
  tall?: boolean;
}) {
  return (
    <section className={styles.section}>
      {title || action ? (
        <div className={styles.head} data-tall={tall ? '' : undefined}>
          {title ? (
            <div className={styles.titleWrap}>
              {icon ? <IconBadge icon={icon} tint={tint} size={28} /> : null}
              <Text variant="heading" lines={1}>
                {title}
              </Text>
            </div>
          ) : (
            <span />
          )}
          {action}
        </div>
      ) : null}
      {children}
    </section>
  );
}

export type CardTone = 'plain' | 'alt' | 'page' | 'ghost' | 'accent' | 'identity' | 'warning' | 'success' | 'danger';

/**
 * The one surface. `tone` picks the fill: `plain` (raised card), `alt` (inset, soft grey), `page` (the page colour, for a block
 * inside a card), `ghost` (no fill; a row-like press target), `accent` (the section wash), `identity` (a person's wash, set by
 * `color`), `warning` / `success` / `danger` (state washes). Only `plain` has a border and shadow. Do not nest plain cards.
 * Interactive (has `onClick`, or `interactive`, or is rendered `as` a link/button): `lift` (hover raise) and `press` (tap scale)
 * are on by default and can be switched off.
 */
export function Card({
  children,
  pad = 'lg',
  tone,
  color,
  radius = 'lg',
  interactive,
  lift = true,
  press = true,
  as: El = 'div',
  ...rest
}: {
  children: ReactNode;
  /** Inner padding step. */
  pad?: 'none' | 'sm' | 'md' | 'lg' | 'xl';
  tone?: CardTone;
  /** Identity colour index (0..7) of the person this card is about; implies `tone="identity"`. */
  color?: number;
  radius?: 'md' | 'lg' | 'pill';
  interactive?: boolean;
  lift?: boolean;
  press?: boolean;
  as?: ElementType;
} & Omit<HTMLAttributes<HTMLElement>, 'color' | 'className' | 'style'>) {
  const live = interactive ?? (!!rest.onClick || El === 'a' || El === 'button');
  const t = tone ?? (color === undefined ? 'plain' : 'identity');
  return (
    <El
      className={[styles.card, live && styles.interactive, live && lift && styles.lift, live && press && styles.press].filter(Boolean).join(' ')}
      data-tone={t}
      data-pad={pad}
      data-radius={radius}
      style={color === undefined ? undefined : identity(color)}
      {...rest}>
      {children}
    </El>
  );
}
