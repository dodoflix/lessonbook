import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

import { SF_SYMBOLS } from '../symbols';

// eslint-disable-next-line @typescript-eslint/no-require-imports
const FEATHER: Record<string, number> = require('@expo/vector-icons/build/vendor/react-native-vector-icons/glyphmaps/Feather.json');

function sources(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const p = join(dir, e.name);
    if (e.isDirectory()) return e.name === '__tests__' ? [] : sources(p);
    return /\.tsx?$/.test(e.name) && e.name !== 'symbols.ts' ? [p] : [];
  });
}

describe('SF Symbols map', () => {
  it('covers every Feather icon name used as a string literal in src', () => {
    const used = new Set<string>();
    for (const file of sources(join(__dirname, '../..'))) {
      for (const m of readFileSync(file, 'utf8').matchAll(/['"]([a-z0-9-]+)['"]/g)) if (m[1] in FEATHER) used.add(m[1]);
    }
    const missing = [...used].filter((n) => !(n in SF_SYMBOLS)).sort();
    expect(missing).toEqual([]);
  });

  it('only maps real Feather names', () => {
    expect(Object.keys(SF_SYMBOLS).filter((n) => !(n in FEATHER))).toEqual([]);
  });
});
