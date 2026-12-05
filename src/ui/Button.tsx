import type { ButtonHTMLAttributes } from 'react';

import styles from './Button.module.css';
import { Icon, type IconName } from './Icon';
import { Spinner } from './Spinner';

export interface ButtonProps extends Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'children' | 'className' | 'style'> {
  label: string;
  icon?: IconName;
  kind?: 'primary' | 'secondary' | 'ghost' | 'danger';
  size?: 'md' | 'lg';
  loading?: boolean;
  /** Fill the width of the column (stacked actions, full-width CTAs). */
  block?: boolean;
}

export function Button({ label, icon, kind = 'secondary', size = 'md', loading, block, disabled, type = 'button', ...rest }: ButtonProps) {
  return (
    <button
      type={type}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      className={[styles.button, styles[kind], size === 'lg' && styles.lg, block && styles.block, loading && styles.loading].filter(Boolean).join(' ')}
      {...rest}>
      <span className={styles.content}>
        {icon ? <Icon name={icon} size={18} /> : null}
        {label}
      </span>
      {loading ? (
        <span className={styles.spinner}>
          <Spinner />
        </span>
      ) : null}
    </button>
  );
}

export interface IconButtonProps extends Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'children' | 'className' | 'style'> {
  icon: IconName;
  /** Accessible name (required: there is no visible text). */
  label: string;
  /** Resting colour: `muted` (default), `accent`, `danger`, or `solid` (the filled accent button, e.g. an "add" action in a header). */
  tone?: 'muted' | 'accent' | 'danger' | 'solid';
  size?: number;
}

export function IconButton({ icon, label, tone, size = 20, type = 'button', ...rest }: IconButtonProps) {
  return (
    <button type={type} aria-label={label} title={label} data-tone={tone} className={styles.icon} {...rest}>
      <Icon name={icon} size={size} />
    </button>
  );
}
