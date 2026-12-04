import { type CSSProperties, type KeyboardEvent, type ReactNode, useEffect, useRef, useState } from 'react';

import styles from './Dialog.module.css';
import type { SectionKey } from './sections';

const EXIT_MS = 170;

/**
 * Modal <dialog> with enter/exit animation. `onClose` runs after the exit animation, whichever way the
 * user closed it: Esc, backdrop click, or `requestClose` (passed to children via the render prop).
 * Ctrl/⌘+Enter calls `onSubmit`.
 */
export function Dialog({
  onClose,
  onSubmit,
  width,
  stable,
  label,
  section,
  children,
}: {
  onClose: () => void;
  onSubmit?: () => void;
  /** Card width in px on wide screens. */
  width?: number;
  stable?: boolean;
  /** Accessible name (usually the title element's text). */
  label: string;
  /** Colours of this section instead of the page behind (e.g. a sheet opened by URL over Today). */
  section?: SectionKey;
  children: (requestClose: () => void) => ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const [closing, setClosing] = useState(false);
  const done = useRef(false);

  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (!d.open) d.showModal();
    // React's autoFocus runs before the dialog is shown (and so is ignored); honour it here.
    // Otherwise focus the dialog itself (not its close button, which would show a focus ring on open).
    (d.querySelector<HTMLElement>('[data-autofocus]') ?? d).focus();
    return () => d.close();
  }, []);

  const requestClose = () => {
    if (done.current) return;
    done.current = true;
    setClosing(true);
    setTimeout(onClose, matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : EXIT_MS);
  };

  const onKeyDown = (e: KeyboardEvent) => {
    // Ignore keys from a dialog nested inside this one (React bubbles through the component tree).
    if (e.key === 'Enter' && (e.metaKey || e.ctrlKey) && onSubmit && (e.target as HTMLElement).closest('dialog') === ref.current) {
      e.preventDefault();
      onSubmit();
    }
  };

  return (
    <dialog
      ref={ref}
      aria-label={label}
      data-section={section}
      tabIndex={-1}
      className={[styles.dialog, closing && styles.closing, stable && styles.stable].filter(Boolean).join(' ')}
      style={width ? ({ '--sheet-w': `${width}px` } as CSSProperties) : undefined}
      onCancel={(e) => {
        // React bubbles `cancel` through the component tree: a picker inside a sheet must not close the sheet too.
        if (e.target !== e.currentTarget) return;
        e.preventDefault();
        requestClose();
      }}
      onClick={(e) => e.target === ref.current && requestClose()}
      onKeyDown={onKeyDown}>
      {children(requestClose)}
    </dialog>
  );
}
