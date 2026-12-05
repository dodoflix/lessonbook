import { useT } from '@/i18n';
import { Button, Card, Section, Text, Toggle } from '@/ui/kit';

import { useEarningsLock } from './lock';
import { askPin } from './PinSheet';
import styles from './Privacy.module.css';

/** Settings → Privacy: the optional PIN that hides earnings. */
export function PrivacySection() {
  const t = useT();
  const { enabled } = useEarningsLock();
  return (
    <Section title={t('privacy.title')} icon="lock">
      <Card className={styles.note}>
        <Toggle label={t('privacy.toggle')} value={enabled} onChange={(on) => void askPin(on ? 'setup' : 'disable')} />
        <Text variant="small" tone="muted" as="p">
          {t('privacy.about')}
        </Text>
        {enabled ? (
          <div className={styles.buttons}>
            <Button label={t('privacy.change.title')} onClick={() => void askPin('change')} />
          </div>
        ) : null}
      </Card>
    </Section>
  );
}
