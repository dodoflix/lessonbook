import type { CSSProperties, ElementType, HTMLAttributes, ReactNode } from 'react';

import { Icon, type IconName } from './Icon';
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
  className,
  icon,
  tint,
}: {
  title?: string;
  action?: ReactNode;
  children: ReactNode;
  className?: string;
  /** Optional badge before the title, in the section's hue. */
  icon?: IconName;
  tint?: SectionKey;
}) {
  return (
    <section className={[styles.section, className].filter(Boolean).join(' ')}>
      {title || action ? (
        <div className={styles.head}>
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

/** A single soft card. Do not nest cards. A card with `onClick` (or rendered `as` a link/button) lifts on hover. */
export function Card({ children, className, padded = true, as: El = 'div', ...rest }: { children: ReactNode; padded?: boolean; as?: ElementType } & HTMLAttributes<HTMLElement>) {
  const interactive = !!rest.onClick || El === 'a' || El === 'button';
  return (
    <El className={[styles.card, padded && styles.pad, interactive && styles.interactive, className].filter(Boolean).join(' ')} {...rest}>
      {children}
    </El>
  );
}
