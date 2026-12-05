/** Progress report: one structured model rendered as in-app preview, plain text and print HTML. */
import type { AttendanceStatus, HomeworkStatus, LessonStatus } from '@/db/schema';
import type { t as translate } from '@/i18n';

import { printDoc } from '@/features/print/doc';
import { attendanceStats, effectiveAttendance, homeworkRate, inPeriod, num, type Period, scorePct, syllabusProgress } from './logic';

/** Language-dependent pieces are passed in so callers (components) re-build the report on a language switch. */
export interface ReportCtx {
  t: typeof translate;
  date: (iso: string) => string;
  month: (iso: string) => string;
}

export interface ReportInput {
  studentName: string;
  subject: string;
  teacher: string;
  period: Period;
  note: string;
  lessons: { date: string; topic: string; status: LessonStatus; att: AttendanceStatus | null; homework_status: HomeworkStatus | null }[];
  assessments: { date: string; title: string; score: number; max_score: number }[];
  syllabus: { title: string; covered_on: string | null }[]; // in order
}

export interface Report {
  title: string;
  meta: string;
  sections: { heading: string; lines: string[]; note?: boolean }[];
  signoff: string;
}

export function buildReport(r: ReportInput, { t, date, month }: ReportCtx): Report {
  const pct = (ratio: number) => t('people.percent', { value: Math.round(ratio * 100) });
  const lessons = r.lessons.filter((l) => inPeriod(l.date, r.period)).sort((a, b) => a.date.localeCompare(b.date));
  const att = lessons.map(effectiveAttendance);
  const stats = attendanceStats(att);
  const hw = homeworkRate(lessons.map((l) => l.homework_status));

  // Excused-only lessons have no attendance rate but did happen (and are listed below): count them instead of denying them.
  const held = att.filter(Boolean).length;
  const summary = stats.total
    ? [t('people.report.attended', { count: stats.total, attended: stats.attended, total: stats.total, pct: pct(stats.rate!) })]
    : [t(held ? 'people.report.held' : 'people.report.noLessons', { count: held })];
  if (hw !== null) summary.push(t('people.report.homework', { pct: pct(hw) }));

  const covered = lessons.filter((l, i) => l.status === 'done' && att[i] !== 'absent' && l.topic.trim()).map((l) => `${date(l.date)}: ${l.topic.trim()}`);
  const sections: Report['sections'] = [{ heading: t('people.report.summary'), lines: summary }];
  if (covered.length) sections.push({ heading: t('people.report.covered'), lines: covered });

  if (r.syllabus.length) {
    const p = syllabusProgress(r.syllabus);
    const next = r.syllabus.find((i) => !i.covered_on);
    sections.push({
      heading: t('people.report.syllabus'),
      lines: [t('people.report.syllabusLine', { covered: p.covered, total: p.total, pct: pct(p.ratio) }), ...(next ? [t('people.report.next', { title: next.title })] : [])],
    });
  }

  const scores = r.assessments.filter((a) => inPeriod(a.date, r.period)).sort((a, b) => a.date.localeCompare(b.date));
  if (scores.length) {
    sections.push({
      heading: t('people.report.scores'),
      lines: scores.map((a) =>
        t('people.report.scoreLine', { title: a.title || t('people.report.untitled'), score: num(a.score), max: num(a.max_score), pct: pct(scorePct(a) / 100), date: date(a.date) }),
      ),
    });
  }
  if (r.note.trim()) sections.push({ heading: t('people.report.note'), lines: [r.note.trim()], note: true });

  const period =
    r.period.kind === 'month' || r.period.kind === 'last' ? month(r.period.from!) : r.period.kind === 'term' ? t('people.report.term') : t('people.report.all');
  return {
    title: t('people.report.title', { name: r.studentName }),
    meta: [r.subject, period].filter(Boolean).join(' · '),
    sections,
    signoff: r.teacher,
  };
}

export function reportText(r: Report): string {
  const body = r.sections.map((s) => `${s.heading}\n${s.lines.map((l) => (s.note ? l : `- ${l}`)).join('\n')}`);
  return [r.title, r.meta, '', body.join('\n\n'), r.signoff ? `\n${r.signoff}` : ''].join('\n').trim();
}

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

export function reportHtml(r: Report, lang: string): string {
  const body = r.sections
    .map((s, i) => {
      const lines = s.note ? `<p class="note">${esc(s.lines[0]).replace(/\n/g, '<br>')}</p>` : `<ul>${s.lines.map((l) => `<li>${esc(l)}</li>`).join('')}</ul>`;
      return `<section${i === 0 ? ' class="lead"' : ''}><h2>${esc(s.heading)}</h2>${lines}</section>`;
    })
    .join('');
  return printDoc({
    lang: esc(lang),
    title: r.meta ? `${r.title} – ${r.meta}` : r.title,
    hue: 'students',
    css: `.by{font-weight:700;font-size:10pt;color:var(--ink);text-align:right}
section{margin-bottom:16pt}
ul{margin:0;padding:0;list-style:none}li{position:relative;padding:4pt 0 4pt 14pt;border-bottom:.5pt solid var(--rule);break-inside:avoid}
li::before{content:"";position:absolute;left:2pt;top:10.5pt;width:5pt;height:5pt;border-radius:50%;background:var(--ink)}
.lead{break-inside:avoid;padding:12pt 16pt;border-radius:10pt;background:var(--wash)}.lead li{border-bottom:0;font-size:12pt;font-weight:600}
.note{margin:0;padding:10pt 14pt;border-radius:8pt;background:var(--wash)}
.sign{margin-top:34pt;width:55mm;padding-top:6pt;border-top:.75pt solid var(--text);font-weight:700;break-inside:avoid}`,
    body: `<header class="head"><div><h1>${esc(r.title)}</h1>${r.meta ? `<p class="meta">${esc(r.meta)}</p>` : ''}</div>${r.signoff ? `<div class="by">${esc(r.signoff)}</div>` : ''}</header>${body}${r.signoff ? `<p class="sign">${esc(r.signoff)}</p>` : ''}`,
  });
}
