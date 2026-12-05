import type { ReactNode } from 'react';

import { IconButton } from '../Button';
import { Row } from '../Stack';
import { Text } from '../Text';
import styles from './Agenda.module.css';

/** The agenda column: scrolls itself (give it a fixed-height parent), reading width, room under it for the phone tab bar. */
export function Agenda({ children }: { children: ReactNode }) {
  return (
    <div className={styles.scroll}>
      <div className={styles.column}>{children}</div>
    </div>
  );
}

/** One day of the agenda: its heading (accent when `today`), an add button and the day's cards. */
export function AgendaDay({ date, heading, today, addLabel, onAdd, children }: { date: string; heading: string; today?: boolean; addLabel: string; onAdd: () => void; children?: ReactNode }) {
  return (
    <section id={`day-${date}`} className={styles.day} aria-labelledby={`dh-${date}`}>
      <Row justify="between">
        <Text variant="heading" id={`dh-${date}`} tone={today ? 'accent' : undefined}>
          {heading}
        </Text>
        <IconButton icon="plus" label={addLabel} onClick={onAdd} />
      </Row>
      {children}
    </section>
  );
}

/** Bring a day of the agenda to the top of its list (the page behind never moves). Smooth unless reduced motion asks otherwise. */
export function scrollToAgendaDay(date: string, animate = true) {
  const smooth = animate && !matchMedia('(prefers-reduced-motion: reduce)').matches;
  document.getElementById(`day-${date}`)?.scrollIntoView({ block: 'start', behavior: smooth ? 'smooth' : 'auto' });
}
