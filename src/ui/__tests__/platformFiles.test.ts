import { existsSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

function files(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? files(join(dir, e.name)) : [join(dir, e.name)]));
}

// Metro tries every platform variant of one extension before the next extension (ts, tsx, …), so `x.ts` would
// silently shadow `x.ios.tsx`. Platform files must share the extension of their base file.
it('every platform file has a base file with the same extension', () => {
  const orphans = files(join(__dirname, '../..'))
    .filter((f) => /\.(ios|android|web|native)\.tsx?$/.test(f))
    .filter((f) => {
      const base = f.replace(/\.(ios|android|web|native)(\.tsx?)$/, '$2');
      const other = base.endsWith('.ts') ? `${base}x` : base.slice(0, -1);
      return existsSync(other) && !existsSync(base);
    });
  expect(orphans).toEqual([]);
});
