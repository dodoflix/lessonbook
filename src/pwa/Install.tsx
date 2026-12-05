import { useState } from 'react';

import { useFirst } from '@/db/db';
import { useT } from '@/i18n';
import { Button, Card, Icon, IconBadge, IconButton, Section, Text } from '@/ui/kit';

import styles from './Install.module.css';
import { hintDue, install, type InstallKind, readSnooze, readVisits, snoozeUntil, useInstallKind, writeSnooze } from './install';

const HOW: Record<Exclude<InstallKind, 'prompt' | null>, string> = { ios: 'common.install.ios', 'safari-mac': 'common.install.safariMac' };

function Body({ kind }: { kind: NonNullable<InstallKind> }) {
  const t = useT();
  return (
    <>
      <IconBadge icon="download" size={40} />
      <span className={styles.text}>
        <Text variant="bodyStrong">{t('common.install.title')}</Text>
        <Text variant="small" tone="muted">
          {t(kind === 'prompt' ? 'common.install.why' : HOW[kind])}
        </Text>
      </span>
      {kind === 'prompt' ? <Button kind="primary" label={t('common.install.action')} onClick={() => void install()} /> : null}
    </>
  );
}

/** Settings row: renders nothing once installed or where the browser cannot install. */
export function InstallRow() {
  const kind = useInstallKind();
  return kind ? (
    <Section>
      <Card className={styles.row}>
        <Body kind={kind} />
      </Card>
    </Section>
  ) : null;
}

/** Quiet one-click entry while the browser offers its install dialog: a labelled row in the sidebar, an icon in the phone Today header. */
export function InstallButton({ variant }: { variant: 'side' | 'header' }) {
  const t = useT();
  if (useInstallKind() !== 'prompt') return null;
  return variant === 'side' ? (
    <button type="button" className={styles.side} onClick={() => void install()}>
      <Icon name="download" size={19} />
      <Text variant="label" color="inherit">
        {t('common.install.title')}
      </Text>
    </button>
  ) : (
    <IconButton icon="download" label={t('common.install.title')} className={styles.header} onClick={() => void install()} />
  );
}

/** Today card that shows up after the first logged lesson or the second visit; "Not now" snoozes it for 14 days. */
export function InstallHint() {
  const t = useT();
  const kind = useInstallKind();
  const lessons = useFirst<{ n: number }>('SELECT COUNT(*) AS n FROM lessons WHERE deleted = 0');
  const [now] = useState(Date.now);
  const [snoozedUntil, setSnoozedUntil] = useState(readSnooze);
  if (!kind || !lessons || !hintDue({ kind, lessons: lessons.n, visits: readVisits(), snoozedUntil, now })) return null;
  const snooze = () => {
    const until = snoozeUntil(Date.now());
    writeSnooze(until);
    setSnoozedUntil(until);
  };
  return (
    <div className={`${styles.row} ${styles.hint}`}>
      <Body kind={kind} />
      <IconButton icon="x" label={t('common.install.later')} onClick={snooze} />
    </div>
  );
}
