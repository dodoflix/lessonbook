import { showBanner } from './banner';
import { respond } from './respond';
import type { Backend, NotifData, Permission } from './types';

/**
 * Browsers cannot schedule notifications without a server, so reminders are timers that live as long
 * as the tab. When the tab is focused (or the Notification permission is missing) they show as an
 * in-app banner; otherwise as a system notification.
 */
const supported = typeof Notification !== 'undefined';

const toPermission = (p: NotificationPermission): Permission => ({
  status: p === 'granted' ? 'granted' : p === 'denied' ? 'denied' : 'undetermined',
  canAskAgain: p === 'default',
});

let timers: ReturnType<typeof setTimeout>[] = [];

function deliver(id: string, title: string, body: string, data: NotifData) {
  if (supported && Notification.permission === 'granted' && !document.hasFocus()) {
    try {
      const n = new Notification(title, { body, tag: id });
      n.onclick = () => {
        window.focus();
        if (data.kind !== 'test') respond({ action: 'open', data });
        n.close();
      };
      return;
    } catch {
      // Some mobile browsers only allow service-worker notifications: fall through to the banner.
    }
  }
  showBanner({ id, title, body, data });
}

const later = (ms: number, fn: () => void) => timers.push(setTimeout(fn, Math.max(0, ms)));

export const backend: Backend = {
  async permission() {
    return supported ? toPermission(Notification.permission) : { status: 'unsupported', canAskAgain: false };
  },

  async request() {
    return supported ? toPermission(await Notification.requestPermission()) : { status: 'unsupported', canAskAgain: false };
  },

  async apply(plan) {
    timers.forEach(clearTimeout);
    timers = [];
    for (const p of plan) later(p.fireAt - Date.now(), () => deliver(p.id, p.title, p.body, p.data));
  },

  async test(title, body) {
    const data: NotifData = { lb: 1, kind: 'test', key: 'test', date: '', url: '/', sig: '', durationMin: 0 };
    later(5000, () => deliver('test', title, body, data));
  },

  listen() {
    return () => {};
  },
};
