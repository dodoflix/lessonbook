/**
 * `confirm()`: the app's replacement for `window.confirm`. Await it from any handler; `<ConfirmHost />` (mounted once in App)
 * shows an alert dialog and resolves `true` only for the confirm button (Esc, backdrop, Cancel → `false`).
 */
import { useEffect, useRef, useState } from 'react';

import { useT } from '@/i18n';

import { Button } from './Button';
import styles from './confirm.module.css';
import { Dialog } from './Dialog';
import { play } from './sound';
import type { SectionKey } from './sections';
import { Text } from './Text';

export interface ConfirmOptions {
  title: string;
  body?: string;
  confirmLabel: string;
  /** Label of the dismissing button (default: Cancel), e.g. "Not now". */
  cancelLabel?: string;
  /** Destructive action: the confirm button is red. */
  danger?: boolean;
}

type Pending = ConfirmOptions & { id: number; section?: SectionKey; resolve: (ok: boolean) => void };
let show: ((p: Pending) => void) | null = null;
let n = 0;

export function confirm(options: ConfirmOptions): Promise<boolean> {
  return new Promise((resolve) => {
    if (!show) return resolve(false);
    // The dialog sits outside the shell: borrow the colours of the section the user is in.
    const host = document.activeElement?.closest('[data-section]') ?? document.querySelector('[data-section]');
    show({ ...options, id: ++n, section: (host?.getAttribute('data-section') as SectionKey | null) ?? undefined, resolve });
  });
}

export function ConfirmHost() {
  const t = useT();
  const [pending, setPending] = useState<Pending | null>(null);
  const answer = useRef(false);
  useEffect(() => {
    // The latest call wins; one still open is cancelled.
    show = (p) => {
      answer.current = false;
      setPending((prev) => {
        prev?.resolve(false);
        return p;
      });
    };
    return () => {
      show = null;
    };
  }, []);
  if (!pending) return null;
  const settle = () => {
    pending.resolve(answer.current);
    setPending(null);
  };
  return (
    <Dialog key={pending.id} compact role="alertdialog" width={420} label={pending.title} section={pending.section} onClose={settle}>
      {(close) => (
        <div className={styles.box}>
          <Text variant="heading" as="h2">
            {pending.title}
          </Text>
          {pending.body ? (
            <Text tone="muted" as="p">
              {pending.body}
            </Text>
          ) : null}
          <div className={styles.actions}>
            <Button label={pending.cancelLabel ?? t('common.actions.cancel')} onClick={close} />
            <Button
              kind={pending.danger ? 'danger' : 'primary'}
              label={pending.confirmLabel}
              onClick={() => {
                answer.current = true;
                if (pending.danger) play('delete');
                close();
              }}
            />
          </div>
        </div>
      )}
    </Dialog>
  );
}
