// Expected user-visible strings come from the app's own locale files, so a copy edit never breaks a test
// and a missing key fails loudly. Same lookup rules as src/i18n: `{{var}}` interpolation, `_one/_other` plurals.
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

export type Lang = 'en' | 'tr';
export const TAGS: Record<Lang, string> = { en: 'en-US', tr: 'tr-TR' };
export type Vars = Record<string, string | number>;
export type T = (key: string, vars?: Vars) => string;

type Tree = { [k: string]: string | Tree };
const root = join(process.cwd(), 'src/i18n/locales');
const trees: Record<string, Tree> = {};
for (const lang of ['en', 'tr']) {
  trees[lang] = {};
  for (const f of readdirSync(join(root, lang)).filter((n) => n.endsWith('.json'))) {
    trees[lang][f.replace(/\.json$/, '')] = JSON.parse(readFileSync(join(root, lang, f), 'utf8'));
  }
}

function lookup(tree: Tree, key: string): string | undefined {
  let node: string | Tree | undefined = tree;
  for (const part of key.split('.')) {
    if (typeof node !== 'object') return undefined;
    node = node[part];
  }
  return typeof node === 'string' ? node : undefined;
}

export function makeT(lang: Lang): T {
  const rules = new Intl.PluralRules(TAGS[lang]);
  return (key, vars) => {
    const tree = trees[lang];
    const plural = vars && typeof vars.count === 'number' ? (lookup(tree, `${key}_${rules.select(vars.count)}`) ?? lookup(tree, `${key}_other`)) : undefined;
    const s = plural ?? lookup(tree, key);
    if (s === undefined) throw new Error(`e2e: missing ${lang} string "${key}"`);
    return vars ? s.replace(/\{\{\s*(\w+)\s*\}\}/g, (m, n: string) => (n in vars ? String(vars[n]) : m)) : s;
  };
}

/** Raw (pipe-separated) list strings such as the sample topics. */
export const list = (lang: Lang, key: string) => makeT(lang)(key).split('|');
