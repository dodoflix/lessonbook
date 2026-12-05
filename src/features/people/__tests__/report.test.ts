import { formatDate, formatMonth } from '@/domain/dates';
import { t } from '@/i18n';

import { periodRange } from '../logic';
import { buildReport, reportHtml, reportText, type ReportInput } from '../report';

const ctx = { t, date: formatDate, month: formatMonth };
const input: ReportInput = {
  studentName: 'Maya <Chen>',
  subject: 'Maths',
  teacher: 'Ms Ortiz',
  period: periodRange('month', '2026-03-20'),
  note: 'Great effort.',
  lessons: [
    { date: '2026-03-10', topic: 'Fractions', status: 'done', att: null, homework_status: 'done', lesson_count: null },
    { date: '2026-03-03', topic: 'Decimals', status: 'done', att: null, homework_status: 'missed', lesson_count: null },
    { date: '2026-03-17', topic: 'Ratios', status: 'no_show', att: null, homework_status: null, lesson_count: null },
    { date: '2026-02-24', topic: 'Old', status: 'done', att: null, homework_status: null, lesson_count: null },
  ],
  assessments: [{ date: '2026-03-12', title: 'Quiz', score: 18, max_score: 20 }],
  syllabus: [
    { title: 'Decimals', covered_on: '2026-03-03' },
    { title: 'Percentages', covered_on: null },
  ],
};

describe('buildReport', () => {
  const r = buildReport(input, ctx);
  it('summarises only the chosen period', () => {
    expect(r.sections[0].lines).toEqual(['Attended 2 of 3 lessons (67%).', 'Homework completed: 50%.']);
  });
  it('lists covered topics oldest first, skipping no-shows', () => {
    const covered = r.sections.find((s) => s.heading === 'What we covered')!.lines;
    expect(covered).toHaveLength(2);
    expect(covered[0]).toContain('Decimals');
    expect(covered[1]).toContain('Fractions');
  });
  it('reports syllabus, scores and note', () => {
    const by = Object.fromEntries(r.sections.map((s) => [s.heading, s.lines]));
    expect(by['Syllabus progress']).toEqual(['1 of 2 topics covered (50%).', 'Next up: Percentages.']);
    expect(by['Scores'][0]).toMatch(/^Quiz: 18\/20 \(90%\)/);
    expect(by['Teacher’s note']).toEqual(['Great effort.']);
  });
  it('renders text and escaped html', () => {
    expect(reportText(r)).toContain('- Attended 2 of 3 lessons');
    expect(reportHtml(r, 'en')).toContain('Maya &lt;Chen&gt;');
    expect(reportHtml(r, 'en')).not.toContain('<Chen>');
  });
  it('keeps a hostile name inside the page footer string from closing the style element', () => {
    const html = reportHtml({ ...r, title: '</style><script>x</script>"' }, 'en');
    expect(html.match(/<\/style>/g)).toHaveLength(1);
    expect(html).not.toContain('<script>');
  });
  it('handles an empty period', () => {
    expect(buildReport({ ...input, lessons: [], assessments: [], syllabus: [], note: '' }, ctx).sections).toEqual([{ heading: 'Summary', lines: ['No lessons recorded in this period.'] }]);
  });
});

describe('buildReport summary without an attendance rate', () => {
  const only = (lessons: ReportInput['lessons']) => buildReport({ ...input, lessons, assessments: [], syllabus: [], note: '' }, ctx).sections;
  it('counts excused lessons instead of claiming there are none, matching "What we covered"', () => {
    const sections = only([{ date: '2026-03-10', topic: 'Fractions', status: 'done', att: 'excused', homework_status: null, lesson_count: null }]);
    expect(sections[0].lines).toEqual(['1 lesson in this period.']);
    expect(sections[1].lines).toHaveLength(1);
  });
  it('still says nothing was recorded when every lesson was cancelled', () => {
    expect(only([{ date: '2026-03-10', topic: '', status: 'cancelled', att: null, homework_status: null, lesson_count: null }])[0].lines).toEqual(['No lessons recorded in this period.']);
  });
  it('counts a two-lesson block as two lessons', () => {
    expect(only([{ date: '2026-03-10', topic: 'Fractions', status: 'done', att: 'excused', homework_status: null, lesson_count: 2 }])[0].lines).toEqual(['2 lessons in this period.']);
    expect(only([{ date: '2026-03-10', topic: 'Fractions', status: 'done', att: null, homework_status: null, lesson_count: 2 }])[0].lines).toEqual(['Attended 2 of 2 lessons (100%).']);
  });
});
