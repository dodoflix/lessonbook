import { t } from '@/i18n';
import { isIos } from '@/pwa/install';

/** Click a temporary download link. The blob URL is revoked late: Safari and Firefox start the download after the click returns. */
export function downloadBlob(blob: Blob, filename: string) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

/** Browser download of a CSV (BOM so spreadsheets read UTF-8). */
export function shareCsv(filename: string, text: string) {
  downloadBlob(new Blob(['\uFEFF', text], { type: 'text/csv;charset=utf-8' }), filename);
}

/**
 * Print a document without printing the app page. iOS prints the whole page from a frame, so there it opens in a
 * new tab with a Print button. Elsewhere it prints from an offscreen, page-sized frame once the fonts have loaded
 * (the system dialog also saves PDF).
 */
export async function printHtml(html: string) {
  if (isIos(navigator.userAgent, navigator.platform, navigator.maxTouchPoints)) {
    const w = window.open('', '_blank');
    if (w) {
      w.document.write(html);
      w.document.close();
      const button = w.document.createElement('button');
      button.className = 'print-btn';
      button.textContent = t('common.actions.print');
      button.onclick = () => w.print();
      w.document.body.append(button);
      return;
    }
  }
  const frame = document.createElement('iframe');
  frame.setAttribute('aria-hidden', 'true');
  // Sized like an A4 page and parked offscreen: a 0x0 frame prints blank or clipped in some engines.
  frame.style.cssText = 'position:fixed;left:-10000px;top:0;width:794px;height:1123px;border:0;visibility:hidden';
  frame.srcdoc = html;
  // Not Promise.withResolvers: it needs Safari 17.4 and this runs on older iPads.
  const loaded = new Promise((r) => (frame.onload = r));
  document.body.appendChild(frame);
  await loaded;
  const win = frame.contentWindow;
  if (!win) return frame.remove();
  win.document.body.getBoundingClientRect(); // layout starts the font downloads fonts.ready waits for
  await Promise.race([win.document.fonts.ready, new Promise((r) => setTimeout(r, 4000))]); // offline or blocked fonts fall back to system sans
  win.print();
  setTimeout(() => frame.remove(), 60_000);
}
