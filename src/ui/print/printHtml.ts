import { useSyncExternalStore } from 'react';

import { isIos, standalone } from '@/pwa/install';

import { printPlan } from './platform';

/** The document shown by `PrintHost`, if any. */
interface Preview {
  html: string;
  title: string;
  via: 'frame' | 'window';
}
let preview: Preview | null = null;
const listeners = new Set<() => void>();
const show = (p: Preview | null) => {
  preview = p;
  listeners.forEach((fn) => fn());
};
// The preview owns one history entry, so Back (and the iOS edge swipe) closes it instead of leaving the screen behind it.
window.addEventListener('popstate', () => preview && show(null));

export const usePreview = () => useSyncExternalStore((fn) => (listeners.add(fn), () => void listeners.delete(fn)), () => preview);
export const closePreview = () => history.back();

/**
 * Print a document without printing the app page. A desktop browser tab prints from an offscreen, page-sized frame once the fonts have loaded
 * (the system dialog also saves PDF). An installed app or iOS browser opens it in the in-app preview instead (`PrintHost`); a new tab or window
 * has no way back there. Resolves true when the preview opened: the screen behind it stays as it is, so the caller should not close itself.
 */
export async function printHtml(html: string): Promise<boolean> {
  const plan = printPlan({ standalone: standalone(), ios: isIos(navigator.userAgent, navigator.platform, navigator.maxTouchPoints) });
  if (plan.preview) {
    history.pushState(history.state, '');
    show({ html, via: plan.via, title: new DOMParser().parseFromString(html, 'text/html').title });
    return true;
  }
  await printFrame(html);
  return false;
}

/** Print `win` once its fonts are in (offline or blocked fonts fall back to system sans after 4 s). */
export async function printWindow(win: Window) {
  win.document.body.getBoundingClientRect(); // layout starts the font downloads fonts.ready waits for
  await Promise.race([win.document.fonts.ready, new Promise((r) => setTimeout(r, 4000))]);
  win.print();
}

async function printFrame(html: string) {
  const frame = document.createElement('iframe');
  frame.setAttribute('aria-hidden', 'true');
  // Sized like an A4 page and parked offscreen: a 0x0 frame prints blank or clipped in some engines.
  frame.style.cssText = 'position:fixed;left:-10000px;top:0;width:794px;height:1123px;border:0;visibility:hidden';
  frame.srcdoc = html;
  // Not Promise.withResolvers: it needs Safari 17.4 and this runs on older iPads.
  const loaded = new Promise((r) => (frame.onload = r));
  document.body.appendChild(frame);
  await loaded;
  if (!frame.contentWindow) return frame.remove();
  await printWindow(frame.contentWindow);
  setTimeout(() => frame.remove(), 60_000);
}
