import { router } from 'expo-router';
import { View } from 'react-native';

import { save } from '@/db/db';
import type { HomeworkStatus } from '@/db/schema';
import { useFormat } from '@/domain/format';
import { useAccountBalance } from '@/features/money/balance';
import { useT } from '@/i18n';
import { Avatar, Button, Chip, Screen, Section, Text } from '@/ui/kit';
import { space, useTheme } from '@/ui/theme';

import { useStudent, useStudentLessons } from './data';
import { ActionRow, BalanceSection, ContactLink, DetailHeader, Loading, NotFound } from './DetailBits';
import { LessonsSection } from './LessonsSection';
import { attendanceStats, effectiveAttendance, homeworkRate } from './logic';
import { ScoresSection } from './ScoresSection';
import { SyllabusSection } from './SyllabusSection';

export function StudentDetail({ id }: { id: string }) {
  const t = useT();
  const f = useFormat();
  const { c } = useTheme();
  const student = useStudent(id);
  const lessons = useStudentLessons(id);
  const balance = useAccountBalance({ studentId: id });
  if (student === undefined || lessons === undefined) return <Loading />;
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
  const hwLabel: Record<HomeworkStatus, string> = { done: t('people.lessons.hwDone'), partial: t('people.lessons.hwPartial'), missed: t('people.lessons.hwMissed') };

  return (
    <Screen>
      <DetailHeader
        avatar={<Avatar name={student.name} color={student.color} size={56} />}
        title={student.name}
        subtitle={[student.subject, student.archived ? t('people.archived') : ''].filter(Boolean).join(' · ')}>
        <View>
          <ContactLink label={student.guardian_name || t('people.guardian')} value={student.guardian_contact} />
          <ContactLink label={t('people.student')} value={student.contact} />
        </View>
        {stats.length ? (
          <Text variant="small" color={c.muted} tabular>
            {stats.join(' · ')}
          </Text>
        ) : null}
        <ActionRow>
          <Button kind="primary" icon="plus" label={t('common.logLesson')} onPress={() => router.push({ pathname: '/log', params: { studentId: id } })} />
          <Button icon="credit-card" label={t('people.actions.payment')} onPress={() => router.push({ pathname: '/payment', params: { studentId: id } })} />
          <Button icon="file-text" label={t('people.actions.report')} onPress={() => router.push({ pathname: '/report/[id]', params: { id } })} />
          <Button icon="edit-2" label={t('common.actions.edit')} onPress={() => router.push({ pathname: '/student-form', params: { id } })} />
        </ActionRow>
      </DetailHeader>

      <Section title={t('people.leftOff.title')}>
        {last ? (
          <View style={{ gap: space.xs }}>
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
                    <Chip key={s} label={hwLabel[s]} selected={last.homework_status === s} onPress={() => setHw(last.homework_status === s ? null : s)} />
                  ))}
                </View>
              </View>
            ) : null}
          </View>
        ) : (
          <Text color={c.muted}>{t('people.leftOff.empty')}</Text>
        )}
      </Section>

      <SyllabusSection owner={{ studentId: id }} />
      <LessonsSection lessons={lessons} />
      <ScoresSection studentId={id} />

      {balance && (balance.billedCents || balance.paidCents) ? <BalanceSection balance={balance} /> : null}
    </Screen>
  );
}
