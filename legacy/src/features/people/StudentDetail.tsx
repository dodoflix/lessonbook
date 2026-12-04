import { router } from 'expo-router';
import { Pressable, View } from 'react-native';

import { save } from '@/db/db';
import { useSettings } from '@/db/settings';
import type { HomeworkStatus } from '@/db/schema';
import { useFormat } from '@/domain/format';
import { ScheduleSection } from '@/features/calendar/ScheduleSection';
import { useUpcoming } from '@/features/calendar/occurrences';
import { useAccountBalance } from '@/features/money/balance';
import { useT } from '@/i18n';
import { Avatar, Card, Chip, Screen, Section, Text } from '@/ui/kit';
import { radius, space, useTheme } from '@/ui/theme';

import { useAssessments, useStudent, useStudentLessons, useSyllabus } from './data';
import { Action, ActionRow, BalanceSection, ContactLink, DetailHeader, Loading, NotFound } from './DetailBits';
import { LessonsSection } from './LessonsSection';
import { attendanceStats, effectiveAttendance, homeworkRate } from './logic';
import { ScoresSection } from './ScoresSection';
import { SyllabusSection } from './SyllabusSection';

export function StudentDetail({ id }: { id: string }) {
  const t = useT();
  const f = useFormat();
  const { c, sections } = useTheme();
  const student = useStudent(id);
  const lessons = useStudentLessons(id);
  const next = useUpcoming(id, 3);
  const syllabus = useSyllabus({ studentId: id });
  const assessments = useAssessments(id);
  const balance = useAccountBalance({ studentId: id });
  const { payMode } = useSettings();
  // Every section's data is in before anything shows, so sections never pop in and push the rest down.
  if (student === undefined || !lessons || !next || !syllabus || !assessments) return <Loading />;
  if (student === null) return <NotFound />;

  const att = attendanceStats(lessons.map(effectiveAttendance));
  const hw = homeworkRate(lessons.map((l) => l.homework_status));
  const last = lessons.find((l) => l.status === 'done');
  const stats = [
    att.rate !== null ? t('people.stats.attendance', { pct: t('people.percent', { value: Math.round(att.rate * 100) }) }) : null,
    hw !== null ? t('people.stats.homework', { pct: t('people.percent', { value: Math.round(hw * 100) }) }) : null,
    lessons.length ? t('people.stats.lessons', { count: lessons.length }) : null,
  ].filter(Boolean);
  const setHw = (status: HomeworkStatus | null) => save('lessons', { id: last!.id, homework_status: status });

  return (
    <Screen section="students">
      <DetailHeader
        avatar={
          <Pressable accessibilityRole="button" accessibilityLabel={t('avatar.edit')} onPress={() => router.push({ pathname: '/avatar', params: { studentId: id } })}>
            <Avatar name={student.name} avatar={student.avatar} seed={student.id} color={student.color} size={80} />
          </Pressable>
        }
        title={student.name}
        subtitle={[student.subject, student.archived ? t('people.archived') : ''].filter(Boolean).join(' · ')}>
        <View>
          <ContactLink label={student.guardian_name || t('people.guardian')} value={student.guardian_contact} />
          <ContactLink label={t('people.student')} value={student.contact} />
        </View>
        {stats.length ? (
          <View style={{ alignSelf: 'flex-start', paddingVertical: space.xs, paddingHorizontal: space.md, borderRadius: radius.pill, backgroundColor: sections.students.bg }}>
            <Text variant="label" color={sections.students.fg} tabular>
              {stats.join(' · ')}
            </Text>
          </View>
        ) : null}
        <ActionRow>
          <Action primary icon="plus" label={t('common.logLesson')} onPress={() => router.push({ pathname: '/log', params: { studentId: id } })} />
          {payMode === 'payday' ? null : <Action icon="credit-card" label={t('people.actions.payment')} onPress={() => router.push({ pathname: '/payment', params: { studentId: id } })} />}
          <Action icon="file-text" label={t('people.actions.report')} onPress={() => router.push({ pathname: '/report/[id]', params: { id } })} />
          <Action icon="edit-2" label={t('common.actions.edit')} onPress={() => router.push({ pathname: '/student-form', params: { id } })} />
        </ActionRow>
      </DetailHeader>

      {last ? (
        <Section title={t('people.leftOff.title')} icon="flag" tint="students">
          <Card style={{ gap: space.xs }}>
            <Text variant="small" color={c.muted}>
              {f.relativeDay(last.date)} · {f.duration(last.duration_min)}
            </Text>
            <Text variant="bodyStrong">{last.topic || t('people.lessons.noTopic')}</Text>
            {last.notes ? <Text color={c.muted}>{last.notes}</Text> : null}
            {last.homework ? (
              <View style={{ gap: space.sm, marginTop: space.sm }}>
                <Text>
                  <Text variant="bodyStrong">{t('people.leftOff.homework')}: </Text>
                  {last.homework}
                </Text>
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.sm }}>
                  {(['done', 'partial', 'missed'] as const).map((s) => (
                    <Chip key={s} label={t(`capture.hw.${s}`)} selected={last.homework_status === s} onPress={() => setHw(last.homework_status === s ? null : s)} />
                  ))}
                </View>
              </View>
            ) : null}
          </Card>
        </Section>
      ) : null}

      <ScheduleSection owner={{ studentId: id }} next={next} />
      <SyllabusSection owner={{ studentId: id }} items={syllabus} />
      <LessonsSection lessons={lessons.filter((l) => l !== last)} />
      <ScoresSection studentId={id} rows={assessments} />

      {balance && (balance.billedCents || balance.paidCents) ? <BalanceSection balance={balance} /> : null}
    </Screen>
  );
}
