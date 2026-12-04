import type { ReactNode } from 'react';
import { useLocation, useNavigate } from 'react-router';

import { useSettings } from '@/db/settings';
import { useFormat } from '@/domain/format';
import { useT } from '@/i18n';
import { EmptyState, Icon, type IconName, IconButton, Section, Text } from '@/ui/kit';

import { contactUrl } from './logic';
import styles from './DetailBits.module.css';

/** Avatar + name block at the top of a detail page, with room for contact lines and stats. On the phone (and until the split view) it has a back button. */
export function DetailHeader({ avatar, title, subtitle, children }: { avatar: ReactNode; title: string; subtitle?: string; children?: ReactNode }) {
  const t = useT();
  const navigate = useNavigate();
  const { key } = useLocation();
  // A direct load has no history to go back to.
  const back = () => (key === 'default' ? navigate('/students', { replace: true }) : navigate(-1));
  return (
    <header className={styles.head}>
      <IconButton icon="arrow-left" label={t('onboarding.back')} className={styles.back} onClick={back} />
      <div className={styles.who}>
        {avatar}
        <div className={styles.titles}>
          <Text as="h1" variant="title" className={styles.name}>
            {title}
          </Text>
          {subtitle ? (
            <Text variant="bodyStrong" tone="accent">
              {subtitle}
            </Text>
          ) : null}
        </div>
      </div>
      {children}
    </header>
  );
}

export const AvatarButton = ({ label, onClick, children }: { label: string; onClick: () => void; children: ReactNode }) => (
  <button type="button" className={styles.avatarBtn} aria-label={label} onClick={onClick}>
    {children}
  </button>
);

/** Phone / email that opens the dialer or mail app. */
export function ContactLink({ label, value }: { label: string; value: string }) {
  const url = contactUrl(value);
  if (!url) return null;
  return (
    <a href={url} className={styles.contact} aria-label={`${label}: ${value}`}>
      <Icon name={value.includes('@') ? 'mail' : 'phone'} size={16} />
      {label} · {value}
    </a>
  );
}

export const Contacts = ({ children }: { children: ReactNode }) => <div className={styles.contacts}>{children}</div>;

export const StatPill = ({ children }: { children: ReactNode }) => (
  <Text variant="label" tabular className={styles.pill}>
    {children}
  </Text>
);

/** Equal-width icon tiles; the row never wraps, so the header keeps one height whatever the actions. */
export const ActionRow = ({ children }: { children: ReactNode }) => <div className={styles.actions}>{children}</div>;

/** Icon over a one-word label. */
export function Action({ icon, label, onClick, primary }: { icon: IconName; label: string; onClick: () => void; primary?: boolean }) {
  return (
    <button type="button" className={[styles.tile, primary && styles.primary].filter(Boolean).join(' ')} onClick={onClick}>
      <Icon name={icon} size={22} />
      <span>{label}</span>
    </button>
  );
}

export function NotFound() {
  const t = useT();
  return <EmptyState icon="user-x" tint="students" title={t('people.notFound.title')} />;
}

/** Billed / paid / owed for a student or paying group. */
export function BalanceSection({ balance }: { balance: { billedCents: number; paidCents: number; balanceCents: number } }) {
  const t = useT();
  const f = useFormat();
  const { currency } = useSettings();
  const owed = balance.balanceCents;
  return (
    <Section title={t('people.balance.title')} icon="credit-card" tint="money">
      <div className={styles.balance}>
        <Text tone="muted" tabular className={styles.balanceLine}>
          {t('people.balance.line', { billed: f.money(balance.billedCents, currency), paid: f.money(balance.paidCents, currency) })}
        </Text>
        <Text variant="bodyStrong" tabular tone={owed > 0 ? 'warning' : 'success'} className={styles.balanceNow}>
          {owed > 0 ? t('people.balance.owed', { amount: f.money(owed, currency) }) : owed < 0 ? t('people.balance.credit', { amount: f.money(-owed, currency) }) : t('people.balance.settled')}
        </Text>
      </div>
    </Section>
  );
}
