import type { ReactNode } from 'react';
import { useLocation, useNavigate } from 'react-router';

import { useT } from '@/i18n';

import { IconButton } from '../Button';
import { Icon } from '../Icon';
import { Text } from '../Text';
import { AvatarButton } from './AvatarButton';
import styles from './DetailHeader.module.css';

export interface Contact {
  label: string;
  value: string;
  /** `tel:` / `mailto:` link. */
  href: string;
}

/**
 * Top of a person or group page: back button (phones and narrow tablets, `backTo` is where a direct load goes), the avatar (a press
 * target when `avatarAction` is set), title, `subtitle` and a `balance` slot under them, then `contacts` (phone / email
 * links; the box is kept even when empty, as the page always had it), a `summary` pill and the `actions` (`ActionTile`s in one row that never wraps, so the header keeps its height).
 */
export function DetailHeader({
  avatar,
  avatarAction,
  title,
  subtitle,
  balance,
  contacts,
  summary,
  actions,
  secondary,
  backTo,
}: {
  avatar: ReactNode;
  avatarAction?: { label: string; onPress: () => void };
  title: string;
  subtitle?: string;
  balance?: ReactNode;
  contacts?: Contact[];
  summary?: string;
  actions?: ReactNode;
  /** A second row of `ActionTile`s under `actions` (archive, delete). */
  secondary?: ReactNode;
  backTo: string;
}) {
  const t = useT();
  const navigate = useNavigate();
  const { key } = useLocation();
  // A direct load has no history to go back to.
  const back = () => (key === 'default' ? navigate(backTo, { replace: true }) : navigate(-1));
  return (
    <header className={styles.head}>
      <div className={styles.back}>
        <IconButton icon="arrow-left" tone="accent" label={t('onboarding.back')} onClick={back} />
      </div>
      <div className={styles.who}>
        {avatarAction ? (
          <AvatarButton label={avatarAction.label} onClick={avatarAction.onPress}>
            {avatar}
          </AvatarButton>
        ) : (
          avatar
        )}
        <div className={styles.titles}>
          <Text as="h1" variant="title" breakAnywhere>
            {title}
          </Text>
          {subtitle ? (
            <Text variant="bodyStrong" tone="accent">
              {subtitle}
            </Text>
          ) : null}
          {balance}
        </div>
      </div>
      {contacts ? (
        <div className={styles.contacts}>
          {contacts.map((c) => (
            <a key={`${c.label}${c.value}`} href={c.href} className={styles.contact} aria-label={`${c.label}: ${c.value}`}>
              <Icon name={c.value.includes('@') ? 'mail' : 'phone'} size={16} />
              {c.label} · {c.value}
            </a>
          ))}
        </div>
      ) : null}
      {summary ? (
        <span className={styles.pill}>
          <Text variant="label" tone="accent" tabular>
            {summary}
          </Text>
        </span>
      ) : null}
      {actions ? <div className={styles.actions}>{actions}</div> : null}
      {secondary ? <div className={styles.actions}>{secondary}</div> : null}
    </header>
  );
}
