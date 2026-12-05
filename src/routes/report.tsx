import { useState } from 'react';
import { useParams } from 'react-router';

import { useSettings } from '@/db/settings';
import { today } from '@/domain/dates';
import { useFormat } from '@/domain/format';
import { useAssessments, useStudent, useStudentLessons, useSyllabus } from '@/features/people/data';
import { type PeriodKind, periodRange } from '@/features/people/logic';
import { buildReport, reportHtml, reportText } from '@/features/people/report';
import { useLanguage, useT } from '@/i18n';
import { closeModal } from '@/nav';
import { Button, Chip, ChipGrid, Field, printHtml, ReportDocument, Row, Sheet, Stack } from '@/ui/kit';

const PERIODS: PeriodKind[] = ['month', 'last', 'term', 'all'];

/** Parent-friendly progress summary: pick a period, add a note, then share, print or copy. */
export function Report() {
  const t = useT();
  const f = useFormat();
  const lang = useLanguage();
  const { id = '' } = useParams();
  const { teacherName } = useSettings();
  const student = useStudent(id);
  const lessons = useStudentLessons(id);
  const assessments = useAssessments(id);
  const syllabus = useSyllabus({ studentId: id });
  const [kind, setKind] = useState<PeriodKind>('month');
  const [note, setNote] = useState('');
  const [copied, setCopied] = useState(false);

  if (student === undefined || !lessons || !assessments || !syllabus) return null; // the sheet appears once, fully formed
  if (student === null) return <Sheet title={t('people.notFound.title')} onClose={closeModal}>{null}</Sheet>;

  const label: Record<PeriodKind, string> = { month: t('people.report.thisMonth'), last: t('people.report.lastMonth'), term: t('people.report.term'), all: t('people.report.all') };
  const report = buildReport(
    { studentName: student.name, subject: student.subject, teacher: teacherName, period: periodRange(kind, today()), note, lessons, assessments, syllabus },
    { t, date: f.date, month: f.month },
  );
  const text = reportText(report);

  const copy = async () => {
    await navigator.clipboard.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };
  // No Web Share API (most desktop browsers): the Copy button covers it. A cancelled share sheet is not an error.
  const share = () => navigator.share({ text, title: report.title }).catch(() => {});

  return (
    <Sheet stable title={t('people.report.screenTitle')} onClose={closeModal}>
      <Stack gap="lg">
        <ChipGrid>
          {PERIODS.map((k) => (
            <Chip key={k} label={label[k]} selected={k === kind} onClick={() => setKind(k)} />
          ))}
        </ChipGrid>
        <Field value={note} onChangeText={setNote} placeholder={t('people.report.noteLabel')} aria-label={t('people.report.noteLabel')} multiline />
        <Row wrap>
          {typeof navigator.share === 'function' ? <Button kind="primary" icon="share-2" label={t('common.actions.share')} onClick={share} /> : null}
          <Button kind={typeof navigator.share === 'function' ? 'secondary' : 'primary'} icon="printer" label={t('common.actions.print')} onClick={() => void printHtml(reportHtml(report, lang))} />
          <Button icon={copied ? 'check' : 'copy'} label={copied ? t('people.report.copied') : t('common.actions.copy')} onClick={copy} />
        </Row>
      </Stack>

      <ReportDocument {...report} />
    </Sheet>
  );
}
