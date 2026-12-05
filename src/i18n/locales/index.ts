/**
 * Language registry. To add a language: copy `en/` to `<code>/`, translate the values,
 * import the files below and add an entry to LANGUAGES. `npm test` checks every language
 * has exactly the English keys.
 */
import enAvatar from './en/avatar.json';
import enCalendar from './en/calendar.json';
import enCapture from './en/capture.json';
import enCommon from './en/common.json';
import enMoney from './en/money.json';
import enOnboarding from './en/onboarding.json';
import enPeople from './en/people.json';
import enPrivacy from './en/privacy.json';
import enReminders from './en/reminders.json';
import enSettings from './en/settings.json';
import enUi from './en/ui.json';
import trAvatar from './tr/avatar.json';
import trCalendar from './tr/calendar.json';
import trCapture from './tr/capture.json';
import trCommon from './tr/common.json';
import trMoney from './tr/money.json';
import trOnboarding from './tr/onboarding.json';
import trPeople from './tr/people.json';
import trPrivacy from './tr/privacy.json';
import trReminders from './tr/reminders.json';
import trSettings from './tr/settings.json';
import trUi from './tr/ui.json';

export const LANGUAGES = [
  { code: 'en', name: 'English', defaultTag: 'en-US' },
  { code: 'tr', name: 'Türkçe', defaultTag: 'tr-TR' },
] as const;

export type Language = (typeof LANGUAGES)[number]['code'];

/** One namespace per file; keys are addressed as `namespace.path.key`. */
export const RESOURCES: Record<Language, object> = {
  en: { avatar: enAvatar, calendar: enCalendar, common: enCommon, capture: enCapture, people: enPeople, privacy: enPrivacy, reminders: enReminders, money: enMoney, onboarding: enOnboarding, settings: enSettings, ui: enUi },
  tr: { avatar: trAvatar, calendar: trCalendar, common: trCommon, capture: trCapture, people: trPeople, privacy: trPrivacy, reminders: trReminders, money: trMoney, onboarding: trOnboarding, settings: trSettings, ui: trUi },
};
