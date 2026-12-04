import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';

import { t } from '@/i18n';

import type { Backend, NotifData, Permission } from './types';

const CHANNEL = 'reminders';
const CHECKIN = 'checkin'; // category ids must not contain ':' or '-'
const ACTION_DONE = 'done';
const ACTION_CANCEL = 'cancel';

Notifications.setNotificationHandler({
  handleNotification: async () => ({ shouldPlaySound: true, shouldSetBadge: false, shouldShowBanner: true, shouldShowList: true }),
});

const toPermission = (p: Notifications.NotificationPermissionsStatus): Permission => ({
  status: p.granted ? 'granted' : p.status === Notifications.PermissionStatus.DENIED ? 'denied' : 'undetermined',
  canAskAgain: p.canAskAgain,
});

// Channel and category carry translated text, so they are (re)declared on every apply to follow the language.
async function declare() {
  if (Platform.OS === 'android') {
    try {
      await Notifications.setNotificationChannelAsync(CHANNEL, { name: t('reminders.channel'), importance: Notifications.AndroidImportance.HIGH });
    } catch (e) {
      // Expo Go 58.0.x throws a NullPointerException here for any input (expo/expo#53907); keep scheduling.
      console.warn('reminders: notification channel not created', e);
    }
  }
  await Notifications.setNotificationCategoryAsync(CHECKIN, [
    // Completed opens the app on the prefilled log sheet: the topic is worth the extra tap.
    { identifier: ACTION_DONE, buttonTitle: t('reminders.actions.completed'), options: { opensAppToForeground: true } },
    { identifier: ACTION_CANCEL, buttonTitle: t('reminders.actions.cancelled'), options: { opensAppToForeground: false } },
  ]);
}

const isOurs = (r: Notifications.NotificationRequest) => r.content.data?.lb === 1 && r.content.data.kind !== 'test';

let lastHandled = '';

export const backend: Backend = {
  async permission() {
    return toPermission(await Notifications.getPermissionsAsync());
  },

  async request() {
    await declare(); // Android 13+ shows the prompt only once a channel exists
    return toPermission(await Notifications.requestPermissionsAsync());
  },

  async apply(plan) {
    if ((await backend.permission()).status !== 'granted') return;
    await declare();
    const scheduled = (await Notifications.getAllScheduledNotificationsAsync()).filter(isOurs);
    const have = new Map(scheduled.map((r) => [r.identifier, r.content.data?.sig]));
    const want = new Set(plan.map((p) => p.id));

    await Promise.all(scheduled.filter((r) => !want.has(r.identifier)).map((r) => Notifications.cancelScheduledNotificationAsync(r.identifier)));
    // Scheduling with an existing identifier replaces that notification, so changed ones need no cancel.
    for (const p of plan) {
      if (have.get(p.id) === p.data.sig) continue;
      await Notifications.scheduleNotificationAsync({
        identifier: p.id,
        content: { title: p.title, body: p.body, data: { ...p.data }, categoryIdentifier: p.kind === 'checkin' ? CHECKIN : undefined },
        trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: p.fireAt, channelId: CHANNEL },
      });
    }
  },

  async test(title, body) {
    await declare();
    const data: NotifData = { lb: 1, kind: 'test', key: 'test', date: '', url: '/', sig: '', durationMin: 0 };
    await Notifications.scheduleNotificationAsync({
      identifier: 'test',
      content: { title, body, data: { ...data } },
      trigger: { type: Notifications.SchedulableTriggerInputTypes.TIME_INTERVAL, seconds: 5, channelId: CHANNEL },
    });
  },

  listen(on) {
    const handle = (r: Notifications.NotificationResponse) => {
      const data = r.notification.request.content.data;
      const stamp = `${r.notification.request.identifier}|${r.notification.date}|${r.actionIdentifier}`;
      if (data?.lb !== 1 || data.kind === 'test' || stamp === lastHandled) return;
      const tap = r.actionIdentifier === Notifications.DEFAULT_ACTION_IDENTIFIER || r.actionIdentifier === ACTION_DONE;
      if (!tap && r.actionIdentifier !== ACTION_CANCEL) return;
      lastHandled = stamp;
      Notifications.clearLastNotificationResponse();
      on({ action: tap ? 'open' : 'cancel', data: data as unknown as NotifData });
    };
    const cold = Notifications.getLastNotificationResponse();
    if (cold) handle(cold);
    const sub = Notifications.addNotificationResponseReceivedListener(handle);
    return () => sub.remove();
  },
};
