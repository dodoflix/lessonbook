import { Alert, AppState, Platform } from 'react-native';

import { getMeta, setMeta, subscribe } from '@/db/db';
import { formatTime } from '@/domain/dates';
import { t } from '@/i18n';

import { loadPlanInput } from './data';
import { getPermission, refreshPermission, requestPermission } from './permission';
import { planReminders } from './plan';
import { backend } from './platform';
import { getPrefs, loadPrefs, savePrefs } from './prefs';
import type { Prefs } from './types';

type Reason = 'start' | 'foreground' | 'change';

/** The notification window is only 7 days; refresh it even when nothing else triggers a sync. */
const REFRESH_MS = 6 * 60 * 60 * 1000;
const ASKED = 'reminders.asked';

let timer: ReturnType<typeof setTimeout> | undefined;
let busy = false;
let again: Reason | null = null;

/** Debounced reconcile. Cheap and idempotent, so callers just fire it whenever something might have changed. */
export function requestSync(delay = 1000, reason: Reason = 'change') {
  clearTimeout(timer);
  timer = setTimeout(() => void flush(reason), delay);
}

async function flush(reason: Reason) {
  if (busy) {
    again = reason;
    return;
  }
  busy = true;
  try {
    await run(reason);
  } catch (e) {
    console.warn('reminders: sync failed', e);
  } finally {
    busy = false;
  }
  if (again) {
    const next = again;
    again = null;
    await flush(next);
  }
}

async function run(reason: Reason) {
  const prefs = getPrefs();
  const permission = await refreshPermission();
  const now = Date.now();
  const input = prefs.before || prefs.checkIn ? await loadPlanInput(now) : null;
  const plan = input ? planReminders(input.occurrences, prefs, now, { t, time: formatTime, name: input.name, topic: input.topic }) : [];
  await backend.apply(plan);
  // Gentle one-time ask, never at launch: only once a change has produced something worth reminding about.
  if (reason === 'change' && plan.length && permission.status === 'undetermined' && Platform.OS !== 'web' && AppState.currentState === 'active') {
    if (await getMeta(ASKED)) return;
    await setMeta(ASKED, '1');
    Alert.alert(t('reminders.prompt.title'), t('reminders.prompt.body'), [
      { text: t('reminders.prompt.later'), style: 'cancel' },
      { text: t('reminders.prompt.allow'), onPress: () => void askPermission() },
    ]);
  }
}

/** Show the OS permission prompt (user gesture), then reconcile. */
export async function askPermission() {
  await requestPermission();
  requestSync(0, 'start');
}

export async function updatePrefs(patch: Partial<Prefs>) {
  const next = { ...getPrefs(), ...patch };
  if ((next.before || next.checkIn) && getPermission().status === 'undetermined') void askPermission();
  await savePrefs(next);
  requestSync(300, 'start');
}

/** Fire a sample reminder in 5 seconds (asks for permission first when needed). */
export async function sendTest() {
  if (getPermission().status === 'undetermined') await requestPermission();
  await backend.test(t('reminders.test.title'), t('reminders.test.body'));
}

/** Start syncing reminders and routing notification responses. Call once onboarding is done and navigation is ready. */
export function startReminders(onResponse: Parameters<typeof backend.listen>[0]): () => void {
  let stopped = false;
  void loadPrefs().then(() => stopped || requestSync(0, 'start'));
  const offDb = subscribe(() => requestSync(1500, 'change'));
  const app = AppState.addEventListener('change', (s) => s === 'active' && requestSync(0, 'foreground'));
  const offResponses = backend.listen(onResponse);
  const interval = setInterval(() => requestSync(0, 'foreground'), REFRESH_MS);
  return () => {
    stopped = true;
    clearTimeout(timer);
    clearInterval(interval);
    offDb();
    app.remove();
    offResponses();
  };
}
