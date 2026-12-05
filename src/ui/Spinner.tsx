import type { CSSProperties } from 'react';

import styles from './Spinner.module.css';

/** The one spinner (Button loading, Loading). Takes the colour of its text; `data-spinner` makes the global reduced-motion rule pulse it instead of spinning. */
export function Spinner({ size = 18, className }: { size?: number; className?: string }) {
  return <span aria-hidden data-spinner className={[styles.spinner, className].filter(Boolean).join(' ')} style={{ '--size': `${size}px` } as CSSProperties} />;
}
