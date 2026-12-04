import { useState } from 'react';

import { useT } from '@/i18n';
import { Button, Card, IconBadge, IconButton, Section, Text } from '@/ui/kit';

import styles from './Install.module.css';
import { install, useInstallKind } from './install';

function Body() {
  const t = useT();
  const kind = useInstallKind();
  return (
    <>
      <IconBadge icon="download" size={40} />
      <span className={styles.text}>
        <Text variant="bodyStrong">{t('settings.install.title')}</Text>
        {kind === 'ios' ? (
          <Text variant="small" tone="muted">
            {t('settings.install.ios')}
          </Text>
        ) : null}
      </span>
      {kind === 'prompt' ? <Button kind="primary" label={t('settings.install.action')} onClick={() => void install()} /> : null}
    </>
  );
}

/** Settings row: renders nothing once installed or where the browser cannot install. */
export function InstallRow() {
  return useInstallKind() ? (
    <Section>
      <Card className={styles.row}>
        <Body />
      </Card>
    </Section>
  ) : null;
}

const KEY = 'install_hint_dismissed';

/** Subtle one-time card (Today): gone for good once closed or installed. */
export function InstallHint() {
  const t = useT();
  const kind = useInstallKind();
  const [gone, setGone] = useState(() => localStorage.getItem(KEY) === '1');
  if (!kind || gone) return null;
  const dismiss = () => {
    localStorage.setItem(KEY, '1');
    setGone(true);
  };
  return (
    <div className={`${styles.row} ${styles.hint}`}>
      <Body />
      <IconButton icon="x" label={t('common.actions.close')} onClick={dismiss} />
    </div>
  );
}
