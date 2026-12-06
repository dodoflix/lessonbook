import { type CSSProperties, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';

import { useT } from '@/i18n';

import { Button, IconButton } from '../Button';
import { Text } from '../Text';
import styles from './PrintPreview.module.css';
import { closePreview, printWindow, usePreview } from './printHtml';

/** A4 at 96 dpi: the document is laid out this wide and scaled down to fit a phone, like a page in a print preview. */
const PAGE_W = 794;
const PAGE_H = 1123;

/**
 * Full-screen preview of a printable document (top-layer dialog): a header that is always on screen (Close, title, Print) over the page in a sized
 * iframe. `via="frame"` prints that iframe alone; `via="window"` (iOS, which prints the calling page) prints the app page with everything but this
 * dialog hidden and the iframe at full height (see the print rules in the stylesheet).
 */
function PrintPreview({ html, title, via }: { html: string; title: string; via: 'frame' | 'window' }) {
  const t = useT();
  const dialog = useRef<HTMLDialogElement>(null);
  const frame = useRef<HTMLIFrameElement>(null);
  const scroller = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(1);
  const [height, setHeight] = useState(PAGE_H);

  useEffect(() => {
    const d = dialog.current!;
    d.showModal();
    d.focus();
    // The window path saves the PDF under the page's title.
    const before = document.title;
    document.title = title;
    return () => {
      document.title = before;
      d.close();
    };
  }, [title]);

  useEffect(() => {
    const el = scroller.current!;
    const fit = () => setScale(Math.min(1, el.clientWidth / PAGE_W));
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // The frame grows to its document, so the dialog scrolls (and the window path prints every page) instead of the frame.
  const measure = () => {
    const win = frame.current?.contentWindow;
    if (!win) return;
    const grow = () => setHeight(win.document.body.offsetHeight);
    grow();
    new (win as Window & typeof globalThis).ResizeObserver(grow).observe(win.document.body);
  };

  const print = () => (via === 'window' ? window.print() : frame.current?.contentWindow && printWindow(frame.current.contentWindow));

  return createPortal(
    <dialog
      ref={dialog}
      className={styles.preview}
      data-via={via}
      aria-label={title}
      tabIndex={-1}
      onCancel={(e) => {
        e.preventDefault();
        closePreview();
      }}>
      <header className={styles.header}>
        <IconButton icon="x" label={t('common.actions.close')} onClick={closePreview} />
        <Text variant="heading" lines={1} center>
          {title}
        </Text>
        <Button kind="primary" icon="printer" label={t('common.actions.printPdf')} onClick={() => void print()} />
      </header>
      <div ref={scroller} className={styles.scroller}>
        <div className={styles.paper} style={{ '--page-w': `${PAGE_W}px`, '--page-h': `${height}px`, '--page-s': scale } as CSSProperties}>
          <iframe ref={frame} className={styles.page} title={title} srcDoc={html} onLoad={measure} />
        </div>
      </div>
    </dialog>,
    document.body,
  );
}

/** Mount once near the app root: shows the preview `printHtml` opened. */
export function PrintHost() {
  const open = usePreview();
  return open ? <PrintPreview {...open} /> : null;
}
