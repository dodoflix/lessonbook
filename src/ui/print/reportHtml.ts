import { printDocument } from './document';

/** A parent-facing progress report: a title line, sections of lines (a `note` section is one free-text paragraph) and a sign-off. */
export interface ReportModel {
  title: string;
  meta: string;
  sections: { heading: string; lines: string[]; note?: boolean }[];
  signoff: string;
}

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/** The report as a printable page (what `ReportDocument` previews). */
export function reportHtml(r: ReportModel, lang: string): string {
  const body = r.sections
    .map((s, i) => {
      const lines = s.note ? `<p class="note">${esc(s.lines[0]).replace(/\n/g, '<br>')}</p>` : `<ul>${s.lines.map((l) => `<li>${esc(l)}</li>`).join('')}</ul>`;
      return `<section${i === 0 ? ' class="lead"' : ''}><h2>${esc(s.heading)}</h2>${lines}</section>`;
    })
    .join('');
  return printDocument({
    lang: esc(lang),
    title: r.meta ? `${r.title} – ${r.meta}` : r.title,
    hue: 'students',
    variant: 'report',
    body: `<header class="head"><div><h1>${esc(r.title)}</h1>${r.meta ? `<p class="meta">${esc(r.meta)}</p>` : ''}</div>${r.signoff ? `<div class="by">${esc(r.signoff)}</div>` : ''}</header>${body}${r.signoff ? `<p class="sign">${esc(r.signoff)}</p>` : ''}`,
  });
}
