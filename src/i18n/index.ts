/**
 * Tiny i18n runtime. Strings live in JSON files under `locales/<lang>/<namespace>.json`
 * using the i18next v4 JSON format (nested keys, `{{var}}` interpolation, `_one`/`_other`
 * plural suffixes), so standard translation tools (Weblate, Crowdin, i18n Ally) read them.
 *
 * In components use `const t = useT()` so a language switch re-renders immediately.
 * Outside React (exports, reports built on demand) the global `t()` reads the active language.
 */
import { useSyncExternalStore } from 'react';

import { getMeta, setMeta } from '@/db/db';

import { LANGUAGES, type Language, RESOURCES } from './locales';

export { LANGUAGES, type Language };

type Vars = Record<string, string | number>;
type Tree = { [k: string]: string | Tree };

const tags = typeof navigator === 'undefined' ? [] : navigator.languages?.length ? navigator.languages : [navigator.language];
const codeOf = (tag: string) => tag.split('-')[0].toLowerCase();
/** First device language we ship, with its full tag (region kept for Intl). */
const device = tags.map((tag) => ({ tag, code: codeOf(tag) })).find((d) => LANGUAGES.some((l) => l.code === d.code));
const detect = (): Language => (device?.code as Language | undefined) ?? 'en';

let lang: Language = detect();
if (typeof document !== 'undefined') document.documentElement.lang = lang; // index.html says "en"; screen readers need the real language from the first paint
const listeners = new Set<() => void>();

/** Active language code. */
export const getLanguage = () => lang;

/** Switch language at runtime; subscribed components re-render. Persisting is the caller's job. */
export function setLanguage(next: Language) {
  if (next === lang) return;
  lang = next;
  if (typeof document !== 'undefined') document.documentElement.lang = next;
  listeners.forEach((fn) => fn());
}

/** Detected device language (used when the user never chose one). */
export const deviceLanguage = detect;

/**
 * BCP 47 tag for Intl formatting: keeps the device region when it speaks the active
 * language (en-GB stays en-GB), otherwise the language's default region.
 */
export function localeTag(): string {
  if (device?.code === lang && device.tag.includes('-')) return device.tag;
  return LANGUAGES.find((l) => l.code === lang)!.defaultTag;
}

const pluralRules = new Map<string, Intl.PluralRules>();
function pluralCategory(n: number): string {
  const tag = localeTag();
  let r = pluralRules.get(tag);
  if (!r) pluralRules.set(tag, (r = new Intl.PluralRules(tag)));
  return r.select(n);
}

function lookup(tree: Tree | undefined, key: string): string | undefined {
  let node: string | Tree | undefined = tree;
  for (const part of key.split('.')) {
    if (typeof node !== 'object') return undefined;
    node = node[part];
  }
  return typeof node === 'string' ? node : undefined;
}

function resolve(language: Language, key: string, vars?: Vars): string | undefined {
  const tree = RESOURCES[language] as Tree;
  if (vars && typeof vars.count === 'number') {
    const plural = lookup(tree, `${key}_${pluralCategory(vars.count)}`) ?? lookup(tree, `${key}_other`);
    if (plural) return plural;
  }
  return lookup(tree, key);
}

/**
 * Translate `namespace.path.key`. `{{name}}` placeholders are filled from `vars`;
 * pass `count` for plural forms. Missing keys fall back to English, then to the key itself.
 */
export function t(key: string, vars?: Vars): string {
  const s = resolve(lang, key, vars) ?? resolve('en', key, vars) ?? key;
  return vars ? s.replace(/\{\{\s*(\w+)\s*\}\}/g, (m, name: string) => (name in vars ? String(vars[name]) : m)) : s;
}

function subscribe(fn: () => void) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

/** Subscribe to the active language. Returns a `t` whose identity changes with the language. */
export function useT(): typeof t {
  const current = useSyncExternalStore(subscribe, getLanguage, getLanguage);
  return translators[current];
}

// One stable function per language so memoized components re-render on switch.
const translators = Object.fromEntries(
  LANGUAGES.map((l) => [l.code, (key: string, vars?: Vars) => t(key, vars)]),
) as Record<Language, typeof t>;

/** Re-render on language change without needing `t` (e.g. components that only format dates). */
export function useLanguage(): Language {
  return useSyncExternalStore(subscribe, getLanguage, getLanguage);
}

/** Load the language saved on this device (call once after openDb). */
export async function restoreLanguage() {
  const saved = await getMeta('language');
  if (saved && LANGUAGES.some((l) => l.code === saved)) setLanguage(saved as Language);
}

/** User picked a language in Settings: switch now and remember it on this device (not synced). */
export async function chooseLanguage(next: Language) {
  setLanguage(next);
  await setMeta('language', next);
}
