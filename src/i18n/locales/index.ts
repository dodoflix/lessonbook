/**
 * Language registry. To add a language: copy `en/` to `<code>/`, translate the values,
 * import the files below and add an entry to LANGUAGES. `npm test` checks every language
 * has exactly the English keys.
 */
import enCapture from './en/capture.json';
import enCommon from './en/common.json';
import enMoney from './en/money.json';
import enPeople from './en/people.json';
import enSettings from './en/settings.json';
import trCapture from './tr/capture.json';
import trCommon from './tr/common.json';
import trMoney from './tr/money.json';
import trPeople from './tr/people.json';
import trSettings from './tr/settings.json';

export const LANGUAGES = [
  { code: 'en', name: 'English', defaultTag: 'en-US' },
  { code: 'tr', name: 'Türkçe', defaultTag: 'tr-TR' },
] as const;

export type Language = (typeof LANGUAGES)[number]['code'];

/** One namespace per file; keys are addressed as `namespace.path.key`. */
export const RESOURCES: Record<Language, object> = {
  en: { common: enCommon, capture: enCapture, people: enPeople, money: enMoney, settings: enSettings },
  tr: { common: trCommon, capture: trCapture, people: trPeople, money: trMoney, settings: trSettings },
};
