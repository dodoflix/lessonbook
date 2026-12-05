import { type CSSProperties, type KeyboardEvent, type PointerEvent, type ReactNode, useEffect, useRef, useState } from 'react';

import { closeModal } from '@/nav';

import styles from './Dialog.module.css';
import { isCoarse } from './layout';
import { keyboardInset, shouldCloseSwipe } from './logic';
import type { SectionKey } from './sections';

const EXIT_MS = 200; // keep in sync with --dur-2 (the exit animation in Dialog.module.css)
/** A tap that lands on the backdrop this soon after the sheet opened is the tail of the tap that opened it (a double tap), not a dismissal. */
const BACKDROP_GRACE_MS = 400;

/** Open dialogs, oldest first. `closeSheet()` closes the top one through its exit animation. */
const open: { close: (after?: () => void) => void }[] = [];

/**
 * Close the sheet from code (Save): runs the exit animation, then `after` (default: the sheet's own `onClose`). Plain
 * `closeModal()` unmounts the dialog at once, so a second tap lands on the page behind it. With no dialog open it is
 * `closeModal()`. A sub-mode sheet whose `onClose` only steps back (e.g. to a view) passes `closeModal` to leave the route.
 */
export function closeSheet(after?: () => void) {
  const top = open.at(-1);
  if (top) top.close(after);
  else closeModal();
}

/**
 * Modal <dialog> with enter/exit animation. `onClose` runs after the exit animation, whichever way the
 * user closed it: Esc, backdrop click, swipe down on a phone, or `requestClose` (passed to children via the render prop).
 * Ctrl/⌘+Enter calls `onSubmit`. Mark the header `data-grab` to let it drag the sheet too.
 */
export function Dialog({
  onClose,
  onSubmit,
  width,
  stable,
  compact,
  label,
  section,
  role,
  children,
}: {
  onClose: () => void;
  onSubmit?: () => void;
  /** Card width in px on wide screens. */
  width?: number;
  /** Minimum height so the card's edge never jumps as content changes; `'phone'` applies it on phones and touch tablets only (a mouse-driven desktop fits the content). */
  stable?: boolean | 'phone';
  /** Short content (a confirmation): no minimum height. */
  compact?: boolean;
  /** Accessible name (usually the title element's text). */
  label: string;
  /** Colours of this section instead of the page behind (e.g. a sheet opened by URL over Today). */
  section?: SectionKey;
  role?: 'alertdialog';
  children: (requestClose: () => void) => ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const [closing, setClosing] = useState(false);
  const done = useRef(false);
  const openedAt = useRef(0);
  const entry = useRef<{ close: (after?: () => void) => void }>({ close: () => {} });

  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    done.current = false;
    openedAt.current = performance.now();
    if (!d.open) d.showModal();
    // React's autoFocus runs before the dialog is shown (and so is ignored); honour it here, except on touch screens where
    // focusing a text field pops the keyboard over the sheet. Otherwise focus the dialog itself (no focus ring on open).
    (isCoarse() ? d : (d.querySelector<HTMLElement>('[data-autofocus]') ?? d)).focus();
    const list = open;
    list.push(entry.current);
    // iOS ignores interactive-widget: fit the sheet into the visual viewport (what the keyboard covers, --kb, and how far Safari panned it, --vv-top).
    const vv = window.visualViewport;
    const lift = () => {
      if (!vv) return;
      const zoomed = vv.scale > 1.01;
      d.style.setProperty('--kb', `${zoomed ? 0 : keyboardInset(window.innerHeight, vv)}px`);
      d.style.setProperty('--vv-top', `${zoomed ? 0 : Math.max(0, Math.round(vv.offsetTop))}px`);
    };
    vv?.addEventListener('resize', lift);
    vv?.addEventListener('scroll', lift);
    lift();
    return () => {
      list.splice(list.indexOf(entry.current), 1);
      vv?.removeEventListener('resize', lift);
      vv?.removeEventListener('scroll', lift);
      d.close();
    };
  }, []);

  const finish = (after: () => void) => {
    if (done.current) return;
    done.current = true;
    setClosing(true);
    setTimeout(after, matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : EXIT_MS);
  };
  const requestClose = () => finish(onClose);
  useEffect(() => {
    entry.current.close = (after) => finish(after ?? onClose);
  });

  // Swipe down from the handle or header (phone sheets): follows the finger with transform only, then closes or springs back.
  const onPointerDown = (e: PointerEvent) => {
    const d = ref.current;
    const target = e.target as Element;
    if (!d || done.current || !target.closest('[data-grab]') || target.closest('button, a, input, select, textarea') || matchMedia('(min-width: 768px)').matches) return;
    const y0 = e.clientY;
    const t0 = e.timeStamp;
    const dy = (ev: globalThis.PointerEvent) => Math.max(0, ev.clientY - y0);
    d.style.transition = 'none';
    const move = (ev: globalThis.PointerEvent) => {
      d.style.transform = `translateY(${dy(ev)}px)`;
    };
    const end = (ev: globalThis.PointerEvent) => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', end);
      window.removeEventListener('pointercancel', end);
      d.style.transition = '';
      if (ev.type === 'pointerup' && shouldCloseSwipe(dy(ev), ev.timeStamp - t0, d.offsetHeight)) requestClose();
      else d.style.transform = '';
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', end);
    window.addEventListener('pointercancel', end);
  };

  const onKeyDown = (e: KeyboardEvent) => {
    // Ignore keys from a dialog nested inside this one (React bubbles through the component tree).
    if (e.key === 'Enter' && (e.metaKey || e.ctrlKey) && onSubmit && !done.current && (e.target as HTMLElement).closest('dialog') === ref.current) {
      e.preventDefault();
      onSubmit();
    }
  };

  return (
    <dialog
      ref={ref}
      role={role}
      aria-label={label}
      data-section={section}
      tabIndex={-1}
      className={[styles.dialog, closing && styles.closing, stable && (stable === 'phone' ? styles.tall : styles.stable), compact && styles.compact].filter(Boolean).join(' ')}
      style={width ? ({ '--sheet-w': `${width}px` } as CSSProperties) : undefined}
      onCancel={(e) => {
        // React bubbles `cancel` through the component tree: a picker inside a sheet must not close the sheet too.
        if (e.target !== e.currentTarget) return;
        e.preventDefault();
        requestClose();
      }}
      // The second tap of a double tap on the launcher lands on whatever is under the finger while the sheet is still sliding in: it must not press that control.
      onClickCapture={(e) => {
        if (e.target !== ref.current && !closing && !matchMedia('(prefers-reduced-motion: reduce)').matches && ref.current?.getAnimations().some((a) => a.playState === 'running')) {
          e.stopPropagation();
          e.preventDefault();
        }
      }}
      onClick={(e) => e.target === ref.current && performance.now() - openedAt.current > BACKDROP_GRACE_MS && requestClose()}
      onPointerDown={onPointerDown}
      onKeyDown={onKeyDown}>
      <div data-sheet-handle data-grab aria-hidden className={styles.handle} />
      {children(requestClose)}
    </dialog>
  );
}
