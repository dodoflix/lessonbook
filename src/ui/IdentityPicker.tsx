import { useId } from 'react';

import { useT } from '@/i18n';

import { Icon } from './Icon';
import { identity, IDENTITY_COUNT } from './identity';
import styles from './IdentityPicker.module.css';
import { Text } from './Text';

/** Pick one of the identity colours (native radios, so arrow keys work). `label` names the group; `showLabel` also prints it above. */
export function IdentityPicker({ value, onChange, label, showLabel = true }: { value: number; onChange: (index: number) => void; label: string; showLabel?: boolean }) {
  const t = useT();
  const name = useId();
  return (
    <div className={styles.picker}>
      {showLabel ? (
        <Text variant="label" tone="muted">
          {label}
        </Text>
      ) : null}
      <div role="radiogroup" aria-label={label} className={styles.swatches}>
        {Array.from({ length: IDENTITY_COUNT }, (_, i) => (
          <label key={i} className={styles.swatch} style={identity(i)}>
            <input type="radio" name={name} checked={i === value} onChange={() => onChange(i)} aria-label={t('people.form.colorN', { n: i + 1 })} />
            <span className={styles.pip} />
            <span className={styles.tick}>
              <Icon name="check" size={18} />
            </span>
          </label>
        ))}
      </div>
    </div>
  );
}
