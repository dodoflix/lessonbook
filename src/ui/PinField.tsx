import { useEffect } from 'react';

import { Field } from './Field';
import styles from './PinField.module.css';
import { play } from './sound';

/**
 * A numeric PIN input: masked digits, letter-spaced, numeric keypad. `shake` is a miss counter: when it changes the field
 * shakes once (pass 0 / undefined for no shake, or never change it to turn the motion off).
 */
export function PinField({ label, value, onChange, error, hint, autoFocus, shake, maxLength = 6 }: { label: string; value: string; onChange: (digits: string) => void; error?: string; hint?: string; autoFocus?: boolean; shake?: number; maxLength?: number }) {
  useEffect(() => {
    if (shake) play('error');
  }, [shake]);
  return (
    <div className={styles.pin} data-shake={shake ? shake % 2 : undefined}>
      <Field
        code
        label={label}
        type="password"
        inputMode="numeric"
        pattern="[0-9]*"
        autoComplete="off"
        maxLength={maxLength}
        value={value}
        onChangeText={(text) => onChange(text.replace(/\D/g, '').slice(0, maxLength))}
        error={error}
        hint={hint}
        autoFocus={autoFocus}
      />
    </div>
  );
}
