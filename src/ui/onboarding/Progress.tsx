import { Text } from '../Text';
import styles from './Progress.module.css';

/** One bar segment per step (filled up to the current one), with a count for people and a progressbar for screen readers. `step` is 0-based; `label` is the accessible name. */
export function StepProgress({ step, total, label }: { step: number; total: number; label: string }) {
  return (
    <div className={styles.progress} role="progressbar" aria-valuemin={1} aria-valuemax={total} aria-valuenow={step + 1} aria-label={label}>
      <span className={styles.count}>
        <Text variant="caption" tabular tone="muted">{`${step + 1}/${total}`}</Text>
      </span>
      <span className={styles.segments}>
        {Array.from({ length: total }, (_, i) => (
          <span key={i} className={[styles.segment, i < step && styles.done, i === step && styles.active].filter(Boolean).join(' ')} />
        ))}
      </span>
    </div>
  );
}
