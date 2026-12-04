import type { ReactNode } from 'react';

import { useT } from '@/i18n';

import { Button, IconButton } from './Button';
import { Dialog } from './Dialog';
import styles from './Dialog.module.css';
import type { SectionKey } from './sections';
import { Text } from './Text';

/**
 * Container for every modal route (log, forms, payment…): a native <dialog> (centered card >= 768px,
 * bottom sheet on phones) with focus trap, inert background, Esc, backdrop click, Ctrl/⌘+Enter = primary.
 * `onClose` runs after the exit animation; put `autoFocus` on the field that should take focus first.
 */
export function Sheet({
  title,
  onClose,
  primary,
  children,
  width = 560,
  stable,
  section,
}: {
  title: string;
  onClose: () => void;
  /** Main action in the header, e.g. { label: 'Save', onPress: save }. */
  primary?: { label: string; onPress: () => void; disabled?: boolean; loading?: boolean };
  children: ReactNode;
  width?: number;
  /** Tall minimum height so the sheet's edge never jumps as fields appear (forms that grow). */
  stable?: boolean;
  /** Colours of this section instead of the page behind (a sheet opened by URL sits over Today). */
  section?: SectionKey;
}) {
  const t = useT();
  const submit = primary && !primary.disabled && !primary.loading ? primary.onPress : undefined;
  return (
    <Dialog onClose={onClose} onSubmit={submit} width={width} stable={stable} section={section} label={title}>
      {(close) => (
        <>
          <header className={styles.header}>
            <IconButton icon="x" label={t('common.actions.close')} onClick={close} />
            <Text variant="heading" lines={1} className={styles.title}>
              {title}
            </Text>
            {primary ? <Button kind="primary" label={primary.label} onClick={primary.onPress} disabled={primary.disabled} loading={primary.loading} /> : <span className={styles.spacer} />}
          </header>
          <div className={styles.body}>{children}</div>
        </>
      )}
    </Dialog>
  );
}
