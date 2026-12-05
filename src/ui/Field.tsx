import { type ChangeEvent, type InputHTMLAttributes, type ReactNode, type TextareaHTMLAttributes, useId } from 'react';

import styles from './Field.module.css';
import { isCoarse } from './layout';
import { Text } from './Text';

type Common = { label?: string; hint?: string; error?: string; /** Unit shown inside the input's end (e.g. "$/h"). */ suffix?: string; onChangeText?: (text: string) => void };
type InputProps = Common & { multiline?: false } & Omit<InputHTMLAttributes<HTMLInputElement>, 'children'>;
type AreaProps = Common & { multiline: true } & Omit<TextareaHTMLAttributes<HTMLTextAreaElement>, 'children'>;

/**
 * Labeled text input (`multiline` → textarea). `onChangeText` is a shortcut for `onChange={(e) => fn(e.target.value)}`.
 * The hint/error row is reserved whenever a `hint` or an `error` prop is passed (even `error={undefined}`), so an error never shifts the layout.
 * `autoFocus` is ignored on touch screens: it would pop the keyboard.
 */
export function Field(props: InputProps | AreaProps): ReactNode {
  const id = useId();
  const { label, hint, error, suffix, onChangeText, multiline, className, onChange, autoFocus, ...rest } = props;
  const note = error ?? hint;
  const focusFirst = autoFocus && !isCoarse();
  const common = {
    id,
    className: [styles.input, suffix && styles.withSuffix, className].filter(Boolean).join(' '),
    autoFocus: focusFirst,
    'data-autofocus': focusFirst || undefined,
    'aria-invalid': error ? true : undefined,
    'aria-describedby': note ? `${id}-note` : undefined,
    onChange: (e: ChangeEvent<HTMLInputElement & HTMLTextAreaElement>) => {
      (onChange as ((e: ChangeEvent<HTMLInputElement & HTMLTextAreaElement>) => void) | undefined)?.(e);
      onChangeText?.(e.target.value);
    },
  };
  return (
    <div className={styles.field}>
      {label ? (
        <label htmlFor={id} className={styles.label}>
          {label}
        </label>
      ) : null}
      {multiline ? (
        <textarea {...common} {...(rest as TextareaHTMLAttributes<HTMLTextAreaElement>)} />
      ) : suffix ? (
        <div className={styles.suffixWrap}>
          <input {...common} {...(rest as InputHTMLAttributes<HTMLInputElement>)} />
          <span className={styles.suffix} aria-hidden>
            {suffix}
          </span>
        </div>
      ) : (
        <input {...common} {...(rest as InputHTMLAttributes<HTMLInputElement>)} />
      )}
      {note || hint !== undefined || 'error' in props ? (
        <Text variant="small" tone={error ? 'danger' : 'muted'} id={`${id}-note`} className={styles.note} role={error ? 'alert' : undefined}>
          {note}
        </Text>
      ) : null}
    </div>
  );
}
