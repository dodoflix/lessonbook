import type { ButtonHTMLAttributes } from 'react';

import styles from './Button.module.css';
import { Icon, type IconName } from './Icon';
import { Spinner } from './Spinner';

export interface ButtonProps extends Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'children'> {
  label: string;
  icon?: IconName;
  kind?: 'primary' | 'secondary' | 'ghost' | 'danger';
  size?: 'md' | 'lg';
  loading?: boolean;
}

export function Button({ label, icon, kind = 'secondary', size = 'md', loading, disabled, className, type = 'button', ...rest }: ButtonProps) {
  return (
    <button
      type={type}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      className={[styles.button, styles[kind], size === 'lg' && styles.lg, loading && styles.loading, className].filter(Boolean).join(' ')}
      {...rest}>
      <span className={styles.content}>
        {icon ? <Icon name={icon} size={18} /> : null}
        {label}
      </span>
      {loading ? <Spinner className={styles.spinner} /> : null}
    </button>
  );
}

export interface IconButtonProps extends Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'children'> {
  icon: IconName;
  /** Accessible name (required: there is no visible text). */
  label: string;
  color?: string;
  size?: number;
}

export function IconButton({ icon, label, color, size = 20, className, style, type = 'button', ...rest }: IconButtonProps) {
  return (
    <button type={type} aria-label={label} title={label} className={[styles.icon, className].filter(Boolean).join(' ')} style={color ? { color, ...style } : style} {...rest}>
      <Icon name={icon} size={size} />
    </button>
  );
}
