import type { Ref } from 'react';

import { IconButton } from './Button';
import { Icon } from './Icon';
import styles from './SearchField.module.css';

/**
 * Pill search box. `label` is its accessible name. With `clearLabel` it keeps a reserved slot at the end (so typing never
 * shifts the input) that shows a clear button once there is text, and Escape clears the text (stopping the key there).
 * The browser's own cancel button is hidden.
 */
export function SearchField({ value, onChange, label, placeholder, clearLabel, inputRef }: { value: string; onChange: (text: string) => void; label: string; placeholder?: string; clearLabel?: string; inputRef?: Ref<HTMLInputElement> }) {
  return (
    <div className={styles.search}>
      <Icon name="search" size={18} />
      <input
        ref={inputRef}
        type="search"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        onKeyDown={clearLabel ? (e) => e.key === 'Escape' && value && (e.stopPropagation(), onChange('')) : undefined}
        aria-label={label}
        placeholder={placeholder ?? label}
      />
      {clearLabel ? value ? <IconButton icon="x" label={clearLabel} size={16} onClick={() => onChange('')} /> : <span className={styles.hold} /> : null}
    </div>
  );
}
