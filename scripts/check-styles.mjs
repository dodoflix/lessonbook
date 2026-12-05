#!/usr/bin/env node
// Style guard: styles live only in src/ui (the kit). Everything else composes kit components.
//   1. no .css file outside src/ui
//   2. no `className=` / `style=` outside src/ui (only `style={identity(...)}` for identity colours is allowed)
//   3. no `className` / `style` prop on kit components: a declared prop member (`className?: string`), a bare destructured one,
//      or an HTML-attribute spread that does not `Omit<…, 'className' | 'style'>`. Kit code may still *use* `style`/`className`
//      on its own elements (DOM `el.style`, print-document CSS strings): only the prop declarations are matched.
// Usage: node scripts/check-styles.mjs [--list]
import { readdirSync, readFileSync } from 'node:fs';
import { join, relative, sep } from 'node:path';

const list = process.argv.includes('--list');
const src = join(import.meta.dirname, '..', 'src');
const files = readdirSync(src, { recursive: true, withFileTypes: true })
  .filter((e) => e.isFile())
  .map((e) => join(e.parentPath, e.name))
  .map((p) => relative(join(src, '..'), p).split(sep).join('/'));

const inKit = (f) => f.startsWith('src/ui/');
const inShowcase = (f) => f.startsWith('src/ui/showcase/'); // the /__kit demo page: dev-only, may style its own frames
const isTest = (f) => /(^|\/)__tests__\//.test(f);
const violations = [];
const add = (file, line, rule, text) => violations.push({ file, line, rule, text: text.trim().slice(0, 110) });
const lineOf = (text, index) => text.slice(0, index).split('\n').length;

for (const f of files) {
  if (f.endsWith('.css') && !inKit(f)) add(f, 1, 'css-outside-ui', 'stylesheet outside src/ui');
  if (!/\.tsx?$/.test(f) || isTest(f)) continue;
  const text = readFileSync(f, 'utf8');
  const lines = text.split('\n');

  if (!inKit(f)) {
    for (const m of text.matchAll(/\bclassName\s*=/g)) add(f, lineOf(text, m.index), 'className', lines[lineOf(text, m.index) - 1]);
    for (const m of text.matchAll(/\bstyle\s*=\s*\{(?!\s*identity\()/g)) add(f, lineOf(text, m.index), 'style', lines[lineOf(text, m.index) - 1]);
  } else if (!inShowcase(f)) {
    lines.forEach((l, i) => {
      if (/^\s*(\/\/|\*|\/\*)/.test(l)) return;
      const member = /(?:^|[{;,(])\s*(?:className|style)\??\s*:\s*(?:React\.)?(?:string|CSSProperties)\b/.test(l) || /^\s*(?:className|style),?\s*$/.test(l);
      const spread = /(?<!\bas\s)\b\w*(?:HTMLAttributes|AttributesWithRef|ComponentProps\w*)</.test(l) && !(/'className'/.test(l) && /'style'/.test(l));
      if (member || spread) add(f, i + 1, 'kit-prop', l);
    });
  }
}

const byFile = new Map();
for (const v of violations) byFile.set(v.file, (byFile.get(v.file) ?? 0) + 1);
if (list) for (const v of violations) console.log(`${v.file}:${v.line} [${v.rule}] ${v.text}`);
else for (const [file, n] of [...byFile].sort((a, b) => b[1] - a[1])) console.log(`${String(n).padStart(4)}  ${file}`);
const rules = Object.entries(Object.groupBy(violations, (v) => v.rule)).map(([r, v]) => `${r}: ${v.length}`).join(', ');
console.log(`\n${violations.length} style violation(s) in ${byFile.size} file(s)${rules ? ` (${rules})` : ''}`);
process.exit(violations.length ? 1 : 0);
