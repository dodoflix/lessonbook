import { type ReactNode, useState } from 'react';

import { useT } from '@/i18n';

import { Button } from './Button';
import styles from './Misc.module.css';
import { Spinner } from './Spinner';

/** Hairline separator. */
export function Divider() {
  return <hr className={styles.divider} />;
}

/** Centered spinner filling the available space. */
export function Loading() {
  return (
    <div className={styles.loading} role="status" aria-busy="true">
      <Spinner size={28} />
    </div>
  );
}

/** Progress bar, `ratio` 0..1; `label` is its accessible name. */
export function Progress({ ratio, label }: { ratio: number; label: string }) {
  const r = Math.max(0, Math.min(1, ratio));
  return (
    <div role="progressbar" aria-label={label} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(r * 100)} className={styles.progress}>
      <span className={styles.bar} style={{ transform: `scaleX(${r})` }} />
    </div>
  );
}

/** Renders at most `limit` items with a Show all / Show less toggle: lists that grow with the data never render unbounded. */
export function Capped<T>({ items, limit = 6, children }: { items: readonly T[]; limit?: number; children: (shown: readonly T[]) => ReactNode }) {
  const t = useT();
  const [all, setAll] = useState(false);
  const capped = items.length > limit;
  return (
    <>
      {children(all || !capped ? items : items.slice(0, limit))}
      {capped ? <Button kind="ghost" icon={all ? 'chevron-up' : 'chevron-down'} label={all ? t('ui.less') : t('ui.more', { count: items.length })} onClick={() => setAll(!all)} /> : null}
    </>
  );
}
