/** Progress report: one structured model rendered as in-app preview, plain text and print HTML. */
import type { AttendanceStatus, HomeworkStatus, LessonStatus } from '@/db/schema';
import type { t as translate } from '@/i18n';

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

  const summary = stats.total
    ? [t('people.report.attended', { count: stats.total, attended: stats.attended, total: stats.total, pct: pct(stats.rate!) })]
    : [t('people.report.noLessons')];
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
    .map((s) => {
      const lines = s.note ? `<p class="note">${esc(s.lines[0]).replace(/\n/g, '<br>')}</p>` : `<ul>${s.lines.map((l) => `<li>${esc(l)}</li>`).join('')}</ul>`;
      return `<h2>${esc(s.heading)}</h2>${lines}`;
    })
    .join('');
  return `<!doctype html><html lang="${esc(lang)}"><head><meta charset="utf-8"><title>${esc(r.title)}</title><style>
@page{margin:22mm 20mm}
body{font-family:Newsreader,Georgia,'Times New Roman',serif;color:#22201c;font-size:12pt;line-height:1.5;max-width:680px;margin:0 auto}
h1{font-size:24pt;font-weight:500;margin:0 0 2pt;letter-spacing:-.3pt}
.meta{color:#6b655c;margin:0 0 18pt;font-family:system-ui,sans-serif;font-size:10pt}
h2{font-size:14pt;font-weight:600;margin:18pt 0 4pt;border-bottom:1px solid #cfc7b8;padding-bottom:2pt}
ul{margin:0;padding-left:16pt}li{margin:2pt 0}
.note{font-style:italic;margin:4pt 0}
.sign{margin-top:28pt;font-style:italic}
</style></head><body><h1>${esc(r.title)}</h1><p class="meta">${esc(r.meta)}</p>${body}${r.signoff ? `<p class="sign">${esc(r.signoff)}</p>` : ''}</body></html>`;
}
