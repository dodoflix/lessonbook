import { version } from '../../../package.json';
import { useT } from '@/i18n';
import { Card, Icon, type IconName, Section, Text } from '@/ui/kit';
import { PRIVACY_URL, REPO_URL, TERMS_URL } from '@/sync/SyncSettings';

import styles from './Settings.module.css';

function ExternalRow({ href, icon, title, subtitle }: { href: string; icon: IconName; title: string; subtitle?: string }) {
  return (
    <a href={href} target="_blank" rel="noopener noreferrer" className={styles.link}>
      <Icon name={icon} size={20} />
      <span className={styles.text}>
        <Text variant="bodyStrong">{title}</Text>
        {subtitle ? (
          <Text variant="small" tone="muted">
            {subtitle}
          </Text>
        ) : null}
      </span>
      <Icon name="external-link" size={16} />
    </a>
  );
}

export function AboutSection() {
  const t = useT();
  return (
    <Section title={t('settings.about.title')} icon="info">
      <Card className={styles.rows}>
        <ExternalRow href={PRIVACY_URL} icon="lock" title={t('settings.about.policy')} subtitle={t('settings.about.privacy')} />
        <ExternalRow href={TERMS_URL} icon="file-text" title={t('settings.about.terms')} />
        <ExternalRow href={REPO_URL} icon="github" title={t('settings.about.source')} subtitle={t('settings.about.version', { version })} />
      </Card>
    </Section>
  );
}
