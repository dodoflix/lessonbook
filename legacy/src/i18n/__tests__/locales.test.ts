import { readdirSync, readFileSync, statSync } from 'fs';
import { join } from 'path';

import { LANGUAGES, RESOURCES } from '../locales';

function keys(node: object, prefix = ''): string[] {
  return Object.entries(node).flatMap(([k, v]) =>
    typeof v === 'object' && v ? keys(v, `${prefix}${k}.`) : [`${prefix}${k}`],
  );
}

const pluralBase = (k: string) => k.replace(/_(zero|one|two|few|many|other)$/, '');

test.each(LANGUAGES.filter((l) => l.code !== 'en').map((l) => l.code))('%s has exactly the English keys', (code) => {
  // Plural suffixes legitimately differ per language, so compare base keys.
  const en = new Set(keys(RESOURCES.en).map(pluralBase));
  const other = new Set(keys(RESOURCES[code]).map(pluralBase));
  expect([...en].filter((k) => !other.has(k))).toEqual([]);
  expect([...other].filter((k) => !en.has(k))).toEqual([]);
});

test('every literal t("…") key used in src exists in English', () => {
  const src = join(__dirname, '..', '..');
  const files: string[] = [];
  const walk = (dir: string) => {
    for (const f of readdirSync(dir)) {
      const p = join(dir, f);
      if (statSync(p).isDirectory()) {
        if (f !== '__tests__' && f !== 'node_modules') walk(p);
      } else if (/\.tsx?$/.test(f)) files.push(p);
    }
  };
  walk(src);
  const en = new Set(keys(RESOURCES.en).map(pluralBase));
  const missing: string[] = [];
  for (const file of files) {
    for (const m of readFileSync(file, 'utf8').matchAll(/\bt\(\s*'([a-z][\w-]*(?:\.[\w-]+)+)'/g)) {
      if (!en.has(m[1])) missing.push(`${m[1]}  (${file.slice(src.length + 1)})`);
    }
  }
  expect(missing).toEqual([]);
});
