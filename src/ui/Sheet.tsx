import { type ReactNode, useId, useRef } from 'react';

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
  primary?: { label: string; onPress: () => void | Promise<void>; disabled?: boolean; loading?: boolean; hint?: string };
  children: ReactNode;
  width?: number;
  /** Tall minimum height so the sheet's edge never jumps as fields appear (forms that grow); `'phone'` = on phones and touch tablets (iPad), a mouse-driven desktop fits the content. */
  stable?: boolean | 'phone';
  /** Colours of this section instead of the page behind (a sheet opened by URL sits over Today). */
  section?: SectionKey;
}) {
  const t = useT();
  const hintId = useId();
  // One save at a time, decided synchronously: the `loading` flag only turns on after the next render, so a second Ctrl+Enter or tap before it
  // would run the action again, and its closeSheet() after the sheet left would navigate back a second time (past the page the sheet covers).
  const running = useRef(false);
  const press = () => {
    if (!primary || running.current) return;
    running.current = true;
    void Promise.resolve(primary.onPress()).finally(() => (running.current = false));
  };
  const submit = primary && !primary.disabled && !primary.loading ? press : undefined;
  return (
    <Dialog onClose={onClose} onSubmit={submit} width={width} stable={stable} section={section} label={title}>
      {(close) => (
        <>
          <header data-grab className={styles.header}>
            <IconButton icon="x" label={t('common.actions.close')} onClick={close} />
            <Text variant="heading" lines={1} center>
              {title}
            </Text>
            {primary ? (
              <Button kind="primary" label={primary.label} onClick={press} disabled={primary.disabled} loading={primary.loading} aria-describedby={primary.hint ? hintId : undefined} />
            ) : (
              <span className={styles.spacer} />
            )}
          </header>
          {primary?.hint ? (
            <div className={styles.hint}>
              <Text variant="small" tone="muted" as="p" center id={hintId}>
                {primary.disabled ? primary.hint : null}
              </Text>
            </div>
          ) : null}
          <div className={styles.body}>{children}</div>
        </>
      )}
    </Dialog>
  );
}
