import { useT } from '@/i18n';
import { Button, Card, Row, Section, Stack, Text, Toggle } from '@/ui/kit';

import { useEarningsLock } from './lock';
import { askPin } from './PinSheet';

/** Settings → Privacy: the optional PIN that hides earnings. */
export function PrivacySection() {
  const t = useT();
  const { enabled } = useEarningsLock();
  return (
    <Section title={t('privacy.title')} icon="lock">
      <Card>
        <Stack>
          <Toggle label={t('privacy.toggle')} value={enabled} onChange={(on) => void askPin(on ? 'setup' : 'disable')} />
          <Text variant="small" tone="muted" as="p">
            {t('privacy.about')}
          </Text>
          {enabled ? (
            <Row wrap>
              <Button label={t('privacy.change.title')} onClick={() => void askPin('change')} />
            </Row>
          ) : null}
        </Stack>
      </Card>
    </Section>
  );
}
