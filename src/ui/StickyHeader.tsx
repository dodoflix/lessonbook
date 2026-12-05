import { type ReactNode, useEffect, useRef } from 'react';

import styles from './StickyHeader.module.css';

/**
 * A header that stays at the top of the surrounding scroller (`Screen`, a sheet body, the onboarding step) while the rest scrolls under it.
 * The one sticky convention: the scroller publishes its top padding as `--scroll-pt`, its horizontal padding as `--scroll-px` and the colour
 * behind its content as `--scroll-bg` (Screen, Dialog body and onboarding already do). The header then sticks flush with the scroller's top edge
 * (not below its padding), is opaque, and with `bleed` (default) spans the scroller's full width past that padding, so nothing shows above,
 * beside or through it. `divider` draws a line and soft shadow under it, only once content has scrolled under it.
 */
export function StickyHeader({ children, bleed = true, divider = false }: { children: ReactNode; bleed?: boolean; divider?: boolean }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el || !divider) return;
    let scroller: HTMLElement | null = el.parentElement;
    while (scroller && !/auto|scroll/.test(getComputedStyle(scroller).overflowY)) scroller = scroller.parentElement;
    if (!scroller) return;
    const host = scroller;
    const update = () => {
      const edge = host.getBoundingClientRect().top + host.clientTop;
      el.dataset.stuck = String(host.scrollTop > 0 && el.getBoundingClientRect().top <= edge + 0.5);
    };
    update();
    host.addEventListener('scroll', update, { passive: true });
    return () => host.removeEventListener('scroll', update);
  }, [divider]);
  return (
    <div ref={ref} className={styles.sticky} data-bleed={bleed ? '' : undefined} data-divider={divider ? '' : undefined}>
      {children}
    </div>
  );
}
