import type { CSSProperties } from 'react';

import { Avatar } from '../Avatar';
import { Pop } from '../motion';
import styles from './Crew.module.css';

export interface CrewMember {
  seed: string;
  size: number;
  /** Lift above the baseline in px, so the row arcs. */
  lift: number;
}

const CREW: readonly CrewMember[] = [
  { seed: 'crew-a', size: 64, lift: 14 },
  { seed: 'crew-b', size: 78, lift: 4 },
  { seed: 'crew-c', size: 96, lift: 0 },
  { seed: 'crew-d', size: 78, lift: 4 },
  { seed: 'crew-e', size: 64, lift: 14 },
];

/** A little group of characters popping in and, with `bob`, waving hello a few times (not under reduced motion). */
export function Crew({ members = CREW, bob = true }: { members?: readonly CrewMember[]; bob?: boolean }) {
  return (
    <div className={styles.crew} aria-hidden>
      {members.map((p, i) => (
        <Pop key={p.seed} delay={i * 90}>
          <div className={styles.member}>
            <div className={bob ? styles.bob : undefined} style={{ marginBottom: p.lift, animationDelay: `${600 + i * 140}ms` } as CSSProperties}>
              <span className={styles.ring}>
                <Avatar name="" seed={p.seed} size={p.size} />
              </span>
            </div>
          </div>
        </Pop>
      ))}
    </div>
  );
}
