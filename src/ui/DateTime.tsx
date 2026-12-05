import { type ChangeEvent, useEffect, useId, useRef, useState } from 'react';

import { localeTag, useT } from '@/i18n';

import styles from './DateTime.module.css';
import { IconButton } from './Button';
import { isCoarse } from './layout';

export interface DateFieldProps {
  label?: string;
  'aria-label'?: string;
  /** 'YYYY-MM-DD' */
  value: string;
  onChange: (date: string) => void;
  /** 'YYYY-MM-DD' bounds, inclusive. */
  min?: string;
  max?: string;
  /** Open the browser's picker on mount (browsers may refuse without a recent gesture). */
  autoOpen?: boolean;
}

export interface TimeFieldProps {
  label?: string;
  'aria-label'?: string;
  /** 'HH:MM' */
  value: string | null;
  onChange: (time: string | null) => void;
  /** Minutes between choices. Default 5. */
  minuteInterval?: 1 | 5 | 10 | 15 | 30;
  /** Allow removing the time (shows a clear button). */
  clearable?: boolean;
  autoOpen?: boolean;
}

function useInput(autoOpen?: boolean) {
  const ref = useRef<HTMLInputElement>(null);
  useEffect(() => {
    // Touch screens: focusing opens the keyboard / wheel unprompted over the sheet, so only pointer devices auto-open.
    if (!autoOpen || isCoarse()) return;
    ref.current?.focus(); // the activating control may be gone (a chip that turned into this field): keep focus inside the dialog
    try {
      ref.current?.showPicker();
    } catch {
      // Browsers refuse showPicker() without a recent user gesture; the field is still right there to click.
    }
  }, [autoOpen]);
  return ref;
}

/**
 * Browsers report '' or a 0002-style year while a date/time is typed digit by digit; a controlled input
 * would snap back and make typing impossible. Keep such drafts locally and tell the parent only about complete values.
 */
function useTyped(value: string, complete: RegExp, onChange: (v: string) => void) {
  const [draft, setDraft] = useState<string | null>(null);
  return {
    value: draft ?? value,
    onChange: (e: ChangeEvent<HTMLInputElement>) => {
      const v = e.target.value;
      setDraft(complete.test(v) ? null : v);
      if (complete.test(v)) onChange(v);
    },
    onBlur: () => setDraft(null),
  };
}

const pop = (e: { currentTarget: HTMLInputElement }) => {
  try {
    e.currentTarget.showPicker();
  } catch {
    // Not every browser allows it; the input's own picker icon still works.
  }
};

/** The browser's own `<input type="date">`; display follows the document language (`lang`). */
export function DateField({ label, value, onChange, min, max, autoOpen, ...aria }: DateFieldProps) {
  const id = useId();
  const ref = useInput(autoOpen);
  const typed = useTyped(value, /^[1-9]\d{3}-\d\d-\d\d$/, onChange);
  return (
    <div className={styles.wrap}>
      {label ? (
        <label htmlFor={id} className={styles.label}>
          {label}
        </label>
      ) : null}
      <input id={id} ref={ref} type="date" lang={localeTag()} className={styles.input} min={min} max={max} onClick={pop} {...aria} {...typed} />
    </div>
  );
}

export function TimeField({ label, value, onChange, minuteInterval = 5, clearable, autoOpen, ...aria }: TimeFieldProps) {
  const t = useT();
  const id = useId();
  const ref = useInput(autoOpen);
  const typed = useTyped(value ?? '', /^\d\d:\d\d$/, onChange);
  return (
    <div className={styles.wrap}>
      {label ? (
        <label htmlFor={id} className={styles.label}>
          {label}
        </label>
      ) : null}
      <div className={styles.row}>
        <input id={id} ref={ref} type="time" lang={localeTag()} className={styles.input} step={minuteInterval * 60} onClick={pop} {...aria} {...typed} />
        {clearable && value ? <IconButton icon="x" label={t('common.actions.close')} onClick={() => onChange(null)} /> : null}
      </div>
    </div>
  );
}
