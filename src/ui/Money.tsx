import { useLayoutEffect, useRef } from 'react';

import { useFormat } from '@/domain/format';
import { useEarningsLock } from '@/features/privacy/lock';
import { useT } from '@/i18n';

import { countAt } from './logic';
import { Text, type TextProps } from './Text';

const DURATION = 520; // keep in sync with --dur-4

/**
 * Formatted amount. `countUp` animates from the previous value (from 0 on first show): the text is rewritten each frame
 * (digits are tabular, so nothing moves) and no layout property changes. Skipped under reduced motion.
 */
export function Money({ cents, currency, countUp, ...rest }: { cents: number; currency: string; countUp?: boolean } & Omit<TextProps, 'children'>) {
  const t = useT();
  const f = useFormat();
  const { locked } = useEarningsLock();
  const text = useRef<HTMLSpanElement>(null);
  const shown = useRef(0);
  // Layout effect: the first painted frame is already the start value, not a flash of the final one.
  useLayoutEffect(() => {
    const el = text.current;
    if (!countUp || !el || locked) return; // locked: nothing to count; it counts up from 0 when unlocked
    const from = shown.current;
    if (from === cents) return;
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) {
      shown.current = cents;
      return;
    }
    el.textContent = f.money(from, currency);
    const t0 = performance.now();
    let raf = requestAnimationFrame(function frame(now) {
      const p = (now - t0) / DURATION;
      el.textContent = f.money(countAt(from, cents, p), currency);
      if (p < 1) raf = requestAnimationFrame(frame);
      else shown.current = cents;
    });
    return () => {
      cancelAnimationFrame(raf);
      el.textContent = f.money(cents, currency); // interrupted: settle on the value React rendered
    };
  }, [countUp, cents, currency, f, locked]);
  return (
    <Text tabular {...rest}>
      <span ref={text} aria-hidden={locked || undefined}>
        {f.money(cents, currency)}
      </span>
      {locked ? <span className="sr-only">{t('privacy.hidden')}</span> : null}
    </Text>
  );
}
