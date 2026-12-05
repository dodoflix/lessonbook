import { Children, type CSSProperties, type ReactNode, useEffect, useRef } from 'react';

import styles from './Chip.module.css';
import { Icon, type IconName } from './Icon';

/** Selectable pill. Use for durations, statuses, filters. `a11y` = accessible name when the label alone is not enough. */
export function Chip({ label, selected, onClick, icon, color, a11y, disabled, className }: { label: string; selected?: boolean; onClick?: () => void; icon?: IconName; color?: string; a11y?: string; disabled?: boolean; className?: string }) {
  return (
    <button
      type="button"
      aria-pressed={selected ?? false}
      aria-label={a11y}
      disabled={disabled}
      onClick={onClick}
      className={[styles.chip, selected && styles.selected, color && styles.tinted, className].filter(Boolean).join(' ')}
      style={color ? ({ '--chip-color': color } as CSSProperties) : undefined}>
      {icon ? <Icon name={icon} size={15} /> : null}
      {label ? label : null}
    </button>
  );
}

/** Suggestions in one line that scrolls sideways instead of wrapping into a wall; the edge fades where more chips hide. */
export function ChipRow({ children }: { children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const update = () => {
      el.dataset.l = el.scrollLeft > 1 ? '1' : '0';
      el.dataset.r = el.scrollWidth - el.clientWidth - el.scrollLeft > 1 ? '1' : '0';
    };
    update();
    el.addEventListener('scroll', update, { passive: true });
    const ro = new ResizeObserver(update);
    ro.observe(el);
    for (const child of el.children) ro.observe(child);
    return () => {
      el.removeEventListener('scroll', update);
      ro.disconnect();
    };
  }, []);
  return (
    <div className={styles.row}>
      <div ref={ref} className={styles.scroller}>
        {children}
      </div>
    </div>
  );
}

/** A few equal choices as a tidy grid (`columns` per row, two by default), instead of chips wrapping into a ragged last line. */
export function ChipGrid({ children, columns = 2 }: { children: ReactNode; columns?: number }) {
  return (
    <div className={styles.grid} style={{ '--cols': columns } as CSSProperties}>
      {Children.toArray(children)}
    </div>
  );
}
