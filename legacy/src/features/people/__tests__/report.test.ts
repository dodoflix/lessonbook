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
    { date: '2026-03-10', topic: 'Fractions', status: 'done', att: null, homework_status: 'done' },
    { date: '2026-03-03', topic: 'Decimals', status: 'done', att: null, homework_status: 'missed' },
    { date: '2026-03-17', topic: 'Ratios', status: 'no_show', att: null, homework_status: null },
    { date: '2026-02-24', topic: 'Old', status: 'done', att: null, homework_status: null },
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
  it('handles an empty period', () => {
    expect(buildReport({ ...input, lessons: [], assessments: [], syllabus: [], note: '' }, ctx).sections).toEqual([{ heading: 'Summary', lines: ['No lessons recorded in this period.'] }]);
  });
});
