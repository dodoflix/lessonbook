import { type ReactNode, useState } from 'react';

import { useT } from '@/i18n';

import { Button } from './Button';
import styles from './Misc.module.css';

/** Hairline separator. */
export function Divider() {
  return <hr className={styles.divider} />;
}

/** Centered spinner filling the available space. */
export function Loading() {
  return (
    <div className={styles.loading} role="status" aria-busy="true">
      <div className={styles.spinner} />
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
