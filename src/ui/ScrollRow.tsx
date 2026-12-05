import { type KeyboardEventHandler, type ReactNode, useEffect, useRef } from 'react';

import styles from './ScrollRow.module.css';

/**
 * One line that scrolls sideways instead of wrapping into a wall (chips, tabs, filters). With `fade` (default) the edge
 * fades where more items hide. Items keep their natural width. Every horizontal scroller is this component.
 */
export function ScrollRow({ children, fade = true, label, onKeyDown, reserve }: { children?: ReactNode; fade?: boolean; /** Accessible name; makes the row a `group`. */ label?: string; /** Keys pressed on an item (roving focus with arrow keys). */ onKeyDown?: KeyboardEventHandler<HTMLDivElement>; /** An empty, invisible row one chip tall: holds the place of items still loading so nothing shifts when they arrive. */ reserve?: boolean }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el || !fade) return;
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
  }, [fade]);
  return (
    <div className={styles.row} data-reserve={reserve ? '' : undefined} aria-hidden={reserve || undefined}>
      <div ref={ref} className={styles.scroller} data-fade={fade ? '' : undefined} role={label ? 'group' : undefined} aria-label={label} onKeyDown={onKeyDown}>
        {children}
      </div>
    </div>
  );
}
