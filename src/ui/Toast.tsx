import { type ReactNode, useEffect } from 'react';
import { createPortal } from 'react-dom';

import styles from './Toast.module.css';

let host: HTMLElement | null = null;

/** The one toast stack: a manual popover lives in the browser's top layer, so toasts sit above sheets without z-index fights. */
function getHost() {
  if (!host) {
    host = document.createElement('div');
    host.popover = 'manual';
    host.className = styles.layer;
    document.body.append(host);
    host.showPopover();
  }
  return host;
}

/** Renders `children` into the shared toast stack (new toasts stack below older ones instead of overlapping). */
export function Toast({ children }: { children: ReactNode }) {
  const el = getHost();
  useEffect(() => {
    // A modal dialog opened after the popover would paint over it: re-raise the layer (only then, it replays animations).
    if (document.querySelector('dialog[open]')) {
      el.hidePopover();
      el.showPopover();
    }
  }, [el]);
  return createPortal(children, el);
}
