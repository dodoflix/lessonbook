import { useT } from '@/i18n';

import { Button } from './Button';
import type { IconName } from './Icon';
import { Fill, Row, Stack } from './Stack';
import { Text } from './Text';

/** Inline "are you sure": the `message` and two equal buttons (Cancel, then the confirming action). Announced as an alert when it appears. */
export function ConfirmRow({ message, confirmLabel, confirmIcon = 'trash-2', cancelLabel, onConfirm, onCancel, kind = 'danger' }: { message: string; confirmLabel: string; confirmIcon?: IconName; cancelLabel?: string; onConfirm: () => void; onCancel: () => void; kind?: 'danger' | 'primary' }) {
  const t = useT();
  return (
    <Stack role="alert">
      <Text tone={kind === 'danger' ? 'danger' : undefined}>{message}</Text>
      <Row>
        <Fill>
          <Button label={cancelLabel ?? t('common.actions.cancel')} onClick={onCancel} block />
        </Fill>
        <Fill>
          <Button kind={kind} icon={confirmIcon} label={confirmLabel} onClick={onConfirm} block />
        </Fill>
      </Row>
    </Stack>
  );
}
