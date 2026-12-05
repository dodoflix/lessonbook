import { IconButton } from './Button';
import styles from './PeriodNav.module.css';
import { Text } from './Text';

/** A period label at the start with previous / next steppers pinned to the end: a longer or shorter label moves nothing. */
export function PeriodNav({ label, onPrev, onNext, prevLabel, nextLabel }: { label: string; onPrev: () => void; onNext: () => void; prevLabel: string; nextLabel: string }) {
  return (
    <div className={styles.nav}>
      <div className={styles.label}>
        <Text variant="heading" tabular>
          {label}
        </Text>
      </div>
      <IconButton icon="chevron-left" label={prevLabel} onClick={onPrev} />
      <IconButton icon="chevron-right" label={nextLabel} onClick={onNext} />
    </div>
  );
}
