/** Shell for printable documents: embedded brand fonts, A4/Letter page setup, ink-on-paper palette, running footer; `variant` picks the document-specific rules (the markup that uses them is built by the feature). */

// Latin + Latin-ext only (Turkish needs ğ ş İ); same files the app already precaches, so printing works offline.
const files = import.meta.glob<string>(['/node_modules/@fontsource/nunito/files/*-latin{,-ext}-{500,600,700}-normal.woff2', '/node_modules/@fontsource/baloo-2/files/*-latin{,-ext}-{600,700}-normal.woff2'], {
  query: '?url',
  import: 'default',
  eager: true,
});
const RANGES = {
  latin: 'U+0000-00FF,U+0131,U+0152-0153,U+02BB-02BC,U+02C6,U+02DA,U+02DC,U+0304,U+0308,U+0329,U+2000-206F,U+20AC,U+2122,U+2191,U+2193,U+2212,U+2215,U+FEFF,U+FFFD',
  'latin-ext':
    'U+0100-02BA,U+02BD-02C5,U+02C7-02CC,U+02CE-02D7,U+02DD-02FF,U+0304,U+0308,U+0329,U+1D00-1DBF,U+1E00-1E9F,U+1EF2-1EFF,U+2020,U+20A0-20AB,U+20AD-20C0,U+2113,U+2C60-2C7F,U+A720-A7FF',
};
const fontFaces = Object.entries(files)
  .map(([path, url]) => {
    const [, family, subset, weight] = /\/(nunito|baloo-2)-(latin(?:-ext)?)-(\d+)-normal\.woff2$/.exec(path)!;
    return `@font-face{font-family:'${family === 'nunito' ? 'Nunito' : 'Baloo 2'}';font-weight:${weight};font-display:swap;src:url(${url}) format('woff2');unicode-range:${RANGES[subset as keyof typeof RANGES]}}`;
  })
  .join('');

/** Deep ink tone of the section hue plus its pale wash, so a printout reads as one colour on white (same hues as the app sections). */
const HUES = {
  money: { ink: '#036639', wash: '#eef8f1' },
  students: { ink: '#8a2b60', wash: '#fef1f6' },
};

/** Document-specific rules. `report`: a parent-facing progress report (lead summary, bullet lists, note, signature line). `statement`: an account statement (key figure, line tables, totals). `export`: an earnings export (key figure, figures box, wide data tables with a total row). */
const VARIANTS = {
  export: `.key{text-align:right;padding:8pt 12pt;border-radius:8pt;background:var(--wash)}
.key span{display:block;font-size:8.5pt;font-weight:600;color:var(--muted)}.key strong{font:700 19pt/1.2 Nunito,system-ui,sans-serif;color:var(--ink);white-space:nowrap}
section{margin-bottom:20pt}.empty{color:var(--muted)}
.sum{break-inside:avoid;margin:0 0 20pt auto;width:min(100%,92mm)}.sum td{padding:4pt 0}
.data{font-size:8.5pt;line-height:1.4}.data th,.data td{padding-right:5pt}.data th:last-child,.data td:last-child{padding-right:0}.data .d{white-space:nowrap}
.data .total td{padding-top:6pt;border-bottom:0;border-top:1.25pt solid var(--ink);font-weight:700;color:var(--ink)}`,
  report: `.by{font-weight:700;font-size:10pt;color:var(--ink);text-align:right}
section{margin-bottom:16pt}
ul{margin:0;padding:0;list-style:none}li{position:relative;padding:4pt 0 4pt 14pt;border-bottom:.5pt solid var(--rule);break-inside:avoid}
li::before{content:"";position:absolute;left:2pt;top:10.5pt;width:5pt;height:5pt;border-radius:50%;background:var(--ink)}
.lead{break-inside:avoid;padding:12pt 16pt;border-radius:10pt;background:var(--wash)}.lead li{border-bottom:0;font-size:12pt;font-weight:600}
.note{margin:0;padding:10pt 14pt;border-radius:8pt;background:var(--wash)}
.sign{margin-top:34pt;width:55mm;padding-top:6pt;border-top:.75pt solid var(--text);font-weight:700;break-inside:avoid}`,
  statement: `.key{text-align:right;padding:8pt 12pt;border-radius:8pt;background:var(--wash)}
.key span{display:block;font-size:8.5pt;font-weight:600;color:var(--muted)}.key strong{font:700 19pt/1.2 Nunito,system-ui,sans-serif;color:var(--ink);white-space:nowrap}
section{margin-bottom:20pt}.d{width:26mm;white-space:nowrap;color:var(--muted)}.m{color:var(--muted)}.empty{color:var(--muted)}
.sum{break-inside:avoid;margin:0 0 0 auto;width:min(100%,92mm)}.sum td{padding:4pt 0}
.sum .final td{padding-top:8pt;border-bottom:0;border-top:1.5pt solid var(--ink);font:700 12pt/1.3 Nunito,system-ui,sans-serif;color:var(--ink)}`,
};

/**
 * `title` is raw text and doubles as the default PDF file name; `body` is already-escaped markup.
 * `@page{margin:0}` makes browsers drop their own header/footer (date, URL, page count), so the page margins are rebuilt in the
 * document: side padding on body, top and bottom spacing in a thead/tfoot that every engine repeats on each printed page.
 */
export function printDocument(o: { lang: string; title: string; hue: keyof typeof HUES; variant: keyof typeof VARIANTS; body: string }): string {
  const { ink, wash } = HUES[o.hue];
  return `<!doctype html><html lang="${o.lang}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${o.title.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`)}</title><style>
${fontFaces}
:root{color-scheme:only light;--ink:${ink};--wash:${wash};--text:#1d1d1b;--muted:#6b6a65;--rule:#d9d7d0}
*{box-sizing:border-box}
html{background:#fff;-webkit-print-color-adjust:exact;print-color-adjust:exact}
body{margin:0;padding:0 18mm;font:500 10.5pt/1.55 Nunito,system-ui,-apple-system,'Segoe UI',sans-serif;color:var(--text);font-variant-numeric:tabular-nums}
@page{size:auto;margin:0}
@media screen{body{max-width:210mm;margin:0 auto;padding:0 18mm}}
h1,h2{font-family:'Baloo 2',Nunito,system-ui,sans-serif;margin:0;line-height:1.15;break-after:avoid}
h1{font-weight:700;font-size:26pt;letter-spacing:-.2pt}
h2{font-weight:600;font-size:13pt;color:var(--ink);margin:0 0 6pt}
.head{display:flex;justify-content:space-between;align-items:flex-end;gap:14mm;padding-bottom:10pt;margin-bottom:18pt;border-bottom:.75pt solid var(--rule);position:relative}
.head::before{content:"";position:absolute;left:0;bottom:-.75pt;width:22mm;height:2.5pt;background:var(--ink)}
.meta{margin:4pt 0 0;color:var(--muted);font-size:10pt}
table{width:100%;border-collapse:collapse}
thead{display:table-header-group}
tr{break-inside:avoid}
.page{table-layout:fixed}.page>*>tr{break-inside:auto}.page>*>tr>td{padding:0;border:0}.pad-top{height:20mm}.pad-bottom{height:22mm}
th{padding:0 0 4pt;text-align:left;font:700 7.5pt/1.2 Nunito,system-ui,sans-serif;text-transform:uppercase;letter-spacing:.7pt;color:var(--muted);border-bottom:1pt solid var(--ink)}
td{padding:5pt 0;border-bottom:.5pt solid var(--rule);vertical-align:top}
.n{text-align:right;white-space:nowrap}
.print-btn{position:fixed;right:12px;bottom:12px;font:700 15px Nunito,system-ui,sans-serif;padding:12px 22px;border:0;border-radius:999px;background:var(--ink);color:#fff;box-shadow:0 2px 10px rgb(0 0 0/.25)}
@media print{.print-btn{display:none}}
${VARIANTS[o.variant]}
</style></head><body><table class="page"><thead><tr><td><div class="pad-top"></div></td></tr></thead><tbody><tr><td>${o.body}</td></tr></tbody><tfoot><tr><td><div class="pad-bottom"></div></td></tr></tfoot></table></body></html>`;
}
