import { version } from '../../../package.json';
import { useT } from '@/i18n';
import { Card, Icon, type IconName, ListRow, Section, Stack } from '@/ui/kit';
import { PRIVACY_URL, REPO_URL, TERMS_URL } from '@/sync/SyncSettings';

const ExternalRow = ({ href, icon, title, subtitle }: { href: string; icon: IconName; title: string; subtitle?: string }) => (
  <ListRow href={href} leading={<Icon name={icon} size={20} tone="accent" />} title={title} subtitle={subtitle} />
);

export function AboutSection() {
  const t = useT();
  return (
    <Section title={t('settings.about.title')} icon="info">
      <Card>
        <Stack gap="xs">
          <ExternalRow href={PRIVACY_URL} icon="lock" title={t('settings.about.policy')} subtitle={t('settings.about.privacy')} />
          <ExternalRow href={TERMS_URL} icon="file-text" title={t('settings.about.terms')} />
          <ExternalRow href={REPO_URL} icon="github" title={t('settings.about.source')} subtitle={t('settings.about.version', { version })} />
        </Stack>
      </Card>
    </Section>
  );
}
