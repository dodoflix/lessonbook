import { type ReactNode, useId } from 'react';

import { useT } from '@/i18n';

import { Button, IconButton } from './Button';
import { Dialog } from './Dialog';
import styles from './Dialog.module.css';
import type { SectionKey } from './sections';
import { Text } from './Text';

/**
 * Container for every modal route (log, forms, payment…): a native <dialog> (centered card >= 768px,
 * bottom sheet with a grab handle on phones: swipe down closes) with focus trap, inert background, Esc, backdrop
 * click, Ctrl/⌘+Enter = primary. `onClose` runs after the exit animation; to close from code (Save) call `closeSheet()`.
 * `autoFocus` fields take focus first on pointer devices; touch devices never auto-open the keyboard.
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
  /** Main action in the header, e.g. { label: 'Save', onPress: save }. `hint` says why it is disabled. */
  primary?: { label: string; onPress: () => void; disabled?: boolean; loading?: boolean; hint?: string };
  children: ReactNode;
  width?: number;
  /** Tall minimum height so the sheet's edge never jumps as fields appear (forms that grow); `'phone'` = on phones only (desktop fits the content). */
  stable?: boolean | 'phone';
  /** Colours of this section instead of the page behind (a sheet opened by URL sits over Today). */
  section?: SectionKey;
}) {
  const t = useT();
  const hintId = useId();
  const submit = primary && !primary.disabled && !primary.loading ? primary.onPress : undefined;
  return (
    <Dialog onClose={onClose} onSubmit={submit} width={width} stable={stable} section={section} label={title}>
      {(close) => (
        <>
          <header data-grab className={styles.header}>
            <IconButton icon="x" label={t('common.actions.close')} onClick={close} />
            <Text variant="heading" lines={1} className={styles.title}>
              {title}
            </Text>
            {primary ? (
              <Button kind="primary" label={primary.label} onClick={primary.onPress} disabled={primary.disabled} loading={primary.loading} aria-describedby={primary.hint ? hintId : undefined} />
            ) : (
              <span className={styles.spacer} />
            )}
          </header>
          {primary?.hint ? (
            <Text variant="small" tone="muted" as="p" center id={hintId} className={styles.hint}>
              {primary.disabled ? primary.hint : null}
            </Text>
          ) : null}
          <div className={styles.body}>{children}</div>
        </>
      )}
    </Dialog>
  );
}
