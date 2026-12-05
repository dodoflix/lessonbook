import type { CSSProperties, ReactNode } from 'react';

import { Pop } from '../motion';
import styles from './Confetti.module.css';

/**
 * A celebration stage: `children` (the user's own character) pops in and, with `hop`, bobs once while a one-shot, non-interactive burst of
 * `pieces` flies from the centre (golden-angle fan, deterministic). Both the burst and the hop are off under reduced motion; `burst={false}` turns the burst off.
 */
export function Confetti({ pieces = 56, burst = true, hop = true, children }: { pieces?: number; burst?: boolean; hop?: boolean; children?: ReactNode }) {
  return (
    <div className={styles.stage}>
      {burst ? (
        <span className={styles.burst} aria-hidden>
          {Array.from({ length: pieces }, (_, i) => {
            const angle = i * 2.399963;
            const dist = 130 + ((i * 37) % 150);
            const round = i % 3 === 0;
            return (
              <span
                key={i}
                className={styles.piece}
                style={
                  {
                    '--dx': `${Math.cos(angle) * dist}px`,
                    '--dy': `${Math.sin(angle) * dist}px`,
                    '--rot': `${i % 2 ? 260 : -260}deg`,
                    '--pw': `${round ? 12 : 8}px`,
                    '--ph': `${round ? 12 : 16}px`,
                    '--r': round ? '50%' : '2px',
                    '--c': `var(--rainbow-${i % 7})`,
                    '--dur': `${1300 + (i % 5) * 120}ms`,
                    '--delay': `${(i % 8) * 30}ms`,
                  } as CSSProperties
                }
              />
            );
          })}
        </span>
      ) : null}
      {children ? (
        <Pop delay={120}>
          <span className={hop ? `${styles.child} ${styles.hop}` : styles.child}>{children}</span>
        </Pop>
      ) : null}
    </div>
  );
}
