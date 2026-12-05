import type { ReactNode } from 'react';

import { useT } from '@/i18n';
import { Button, EmptyState, Icon, IconButton, Text } from '@/ui/kit';

import { lock, useEarningsLock } from './lock';
import { askPin } from './PinSheet';
import styles from './Privacy.module.css';

/** Shown instead of anything that would reveal earnings (the Money tab, the payment sheet) while the PIN lock is on. `compact`: one row, for a field or a settings card. */
export function LockedState({ compact }: { compact?: boolean }) {
  const t = useT();
  if (compact)
    return (
      <div className={styles.compact}>
        <Icon name="lock" size={20} />
        <Text tone="muted">{t('privacy.hidden')}</Text>
        <Button icon="eye" label={t('privacy.locked.action')} onClick={() => void askPin('unlock')} />
      </div>
    );
  return (
    <EmptyState
      icon="lock"
      tint="money"
      title={t('privacy.locked.title')}
      body={t('privacy.locked.body')}
      action={<Button kind="primary" icon="eye" label={t('privacy.locked.action')} onClick={() => void askPin('unlock')} />}
    />
  );
}

/** Its children while unlocked, the compact locked row while the PIN lock is on. */
export function LockGate({ children }: { children: ReactNode }) {
  return useEarningsLock().locked ? <LockedState compact /> : children;
}

/** Lock now / Unlock, only while the PIN lock is on: an icon in the Money header, a labelled row in the sidebar. */
export function LockButton({ variant }: { variant: 'header' | 'side' }) {
  const t = useT();
  const { enabled, locked } = useEarningsLock();
  if (!enabled) return null;
  const label = t(locked ? 'privacy.unlock.title' : 'privacy.lockNow');
  const onClick = locked ? () => void askPin('unlock') : lock;
  const icon = locked ? 'eye' : 'eye-off';
  return variant === 'side' ? (
    <button type="button" className={styles.side} onClick={onClick}>
      <Icon name={icon} size={19} />
      <Text variant="label" color="inherit">
        {label}
      </Text>
    </button>
  ) : (
    <IconButton icon={icon} label={label} className={styles.header} onClick={onClick} />
  );
}
