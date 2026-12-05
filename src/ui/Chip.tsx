import type { ReactNode } from 'react';

import styles from './Chip.module.css';
import { Icon, type IconName } from './Icon';
import { Grid } from './Stack';

/** Selectable pill. Use for durations, statuses, filters. `a11y` = accessible name when the label alone is not enough; `tabIndex` for roving focus inside a ScrollRow; `wide` keeps a toggle with changing labels one width. */
export function Chip({ label, selected, onClick, icon, tone, a11y, disabled, tabIndex, wide }: { label: string; selected?: boolean; onClick?: () => void; icon?: IconName; tone?: 'danger' | 'warning' | 'success'; a11y?: string; disabled?: boolean; tabIndex?: number; wide?: boolean }) {
  return (
    <button
      type="button"
      aria-pressed={selected ?? false}
      aria-label={a11y}
      disabled={disabled}
      tabIndex={tabIndex}
      onClick={onClick}
      data-tone={tone}
      className={[styles.chip, selected && styles.selected, wide && styles.wide].filter(Boolean).join(' ')}>
      {icon ? <Icon name={icon} size={15} /> : null}
      {label ? label : null}
    </button>
  );
}

/** A few equal choices as a tidy grid (`columns` per row, two by default), instead of chips wrapping into a ragged last line. */
export function ChipGrid({ children, columns = 2 }: { children: ReactNode; columns?: number }) {
  return (
    <Grid columns={columns} gap="sm">
      {children}
    </Grid>
  );
}
