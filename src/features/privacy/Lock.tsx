import type { ReactNode } from 'react';

import { useT } from '@/i18n';
import { Button, EmptyState, Fill, Icon, IconButton, Row, SidebarItem, Text, useLayout } from '@/ui/kit';

import { lock, useEarningsLock } from './lock';
import { askPin } from './PinSheet';

/** Shown instead of anything that would reveal earnings (the Money tab, the payment sheet) while the PIN lock is on. `compact`: one row, for a field or a settings card. */
export function LockedState({ compact }: { compact?: boolean }) {
  const t = useT();
  if (compact)
    return (
      <Row gap="md" minHeight="field">
        <Icon name="lock" size={20} tone="muted" />
        <Fill>
          <Text tone="muted">{t('privacy.hidden')}</Text>
        </Fill>
        <Button icon="eye" label={t('privacy.locked.action')} onClick={() => void askPin('unlock')} />
      </Row>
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

/** Lock now / Unlock, only while the PIN lock is on: an icon in the Money header on phones, a labelled row in the sidebar (which carries the entry wherever it is shown). */
export function LockButton({ variant }: { variant: 'header' | 'side' }) {
  const t = useT();
  const { wide } = useLayout();
  const { enabled, locked } = useEarningsLock();
  if (!enabled || (variant === 'header' && wide)) return null;
  const label = t(locked ? 'privacy.unlock.title' : 'privacy.lockNow');
  const onClick = locked ? () => void askPin('unlock') : lock;
  const icon = locked ? 'eye' : 'eye-off';
  return variant === 'side' ? <SidebarItem quiet icon={icon} label={label} onClick={onClick} /> : <IconButton icon={icon} label={label} onClick={onClick} />;
}
