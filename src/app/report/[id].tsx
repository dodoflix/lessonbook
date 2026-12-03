import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Platform, Share, View } from 'react-native';

import { useSettings } from '@/db/settings';
import { today } from '@/domain/dates';
import { useFormat } from '@/domain/format';
import { printHtml } from '@/features/money/share';
import { useAssessments, useStudent, useStudentLessons, useSyllabus } from '@/features/people/data';
import { Loading, NotFound } from '@/features/people/DetailBits';
import { type PeriodKind, periodRange } from '@/features/people/logic';
import { buildReport, reportHtml, reportText } from '@/features/people/report';
import { useLanguage, useT } from '@/i18n';
import { Button, Card, Chip, Field, IconButton, Screen, Text } from '@/ui/kit';
import { space, useTheme } from '@/ui/theme';

const PERIODS: PeriodKind[] = ['month', 'last', 'term', 'all'];

const copy = (text: string) => navigator.clipboard.writeText(text);

/** Parent-friendly progress summary: pick a period, add a note, then share, print or save as PDF. */
export default function ReportScreen() {
  const t = useT();
  const f = useFormat();
  const lang = useLanguage();
  const { c } = useTheme();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { teacherName } = useSettings();
  const student = useStudent(id);
  const lessons = useStudentLessons(id);
  const assessments = useAssessments(id);
  const syllabus = useSyllabus({ studentId: id });
  const [kind, setKind] = useState<PeriodKind>('month');
  const [note, setNote] = useState('');
  const [copied, setCopied] = useState(false);

  const close = () => (router.canGoBack() ? router.back() : router.replace({ pathname: '/students/[id]', params: { id } }));
  const label: Record<PeriodKind, string> = { month: t('people.report.thisMonth'), last: t('people.report.lastMonth'), term: t('people.report.term'), all: t('people.report.all') };

  if (student === undefined || !lessons || !assessments || !syllabus) return <Loading />;
  if (student === null) return <NotFound />;

  const report = buildReport(
    { studentName: student.name, subject: student.subject, teacher: teacherName, period: periodRange(kind, today()), note, lessons, assessments, syllabus },
    { t, date: f.date, month: f.month },
  );
  const text = reportText(report);

  const share = async () => {
    try {
      await Share.share({ message: text, title: report.title });
    } catch {
      // Browsers without the Web Share API: fall back to the clipboard.
      if (Platform.OS === 'web') await onCopy();
    }
  };
  const onCopy = async () => {
    await copy(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <Screen title={t('people.report.screenTitle')} actions={<IconButton icon="x" label={t('common.actions.close')} onPress={close} />}>
      <View style={{ gap: space.lg, marginTop: space.md }}>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.sm }}>
          {PERIODS.map((k) => (
            <Chip key={k} label={label[k]} selected={k === kind} onPress={() => setKind(k)} />
          ))}
        </View>
        <Field label={t('people.report.noteLabel')} value={note} onChangeText={setNote} placeholder={t('people.report.notePlaceholder')} multiline />
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.sm }}>
          <Button kind="primary" icon="share-2" label={t('common.actions.share')} onPress={share} />
          <Button icon="printer" label={t('people.report.print')} onPress={() => printHtml(reportHtml(report, lang))} />
          {Platform.OS === 'web' ? <Button icon={copied ? 'check' : 'copy'} label={copied ? t('people.report.copied') : t('common.actions.copy')} onPress={onCopy} /> : null}
        </View>

        <Card style={{ gap: space.md }}>
          <View>
            <Text variant="title">{report.title}</Text>
            {report.meta ? (
              <Text color={c.muted} style={{ marginTop: 2 }}>
                {report.meta}
              </Text>
            ) : null}
          </View>
          {report.sections.map((s) => (
            <View key={s.heading} style={{ gap: space.xs }}>
              <Text variant="heading">{s.heading}</Text>
              {s.lines.map((l, i) => (
                <Text key={i} style={s.note ? { fontFamily: 'Newsreader_400Regular_Italic', fontStyle: 'italic' } : undefined}>
                  {s.note ? l : `· ${l}`}
                </Text>
              ))}
            </View>
          ))}
          {report.signoff ? (
            <Text color={c.muted} style={{ fontFamily: 'Newsreader_400Regular_Italic' }}>
              {report.signoff}
            </Text>
          ) : null}
        </Card>
      </View>
    </Screen>
  );
}
