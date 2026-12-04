import { save } from '@/db/db';
import type { HomeworkStatus } from '@/db/schema';
import { useSettings } from '@/db/settings';
import { useFormat } from '@/domain/format';
import { useUpcoming } from '@/features/calendar/occurrences';
import { useAccountBalance } from '@/features/money/balance';
import { useT } from '@/i18n';
import { openModal } from '@/nav';
import { Avatar, Card, Chip, Loading, Screen, Section, Text } from '@/ui/kit';

import { useAssessments, useStudent, useStudentLessons, useSyllabus } from './data';
import { Action, ActionRow, AvatarButton, BalanceSection, ContactLink, Contacts, DetailHeader, NotFound, StatPill } from './DetailBits';
import { LessonsSection } from './LessonsSection';
import { attendanceStats, effectiveAttendance, homeworkRate } from './logic';
import { ScheduleSection } from './ScheduleSection';
import { ScoresSection } from './ScoresSection';
import styles from './sections.module.css';
import { SyllabusSection } from './SyllabusSection';

export function StudentDetail({ id }: { id: string }) {
  const t = useT();
  const f = useFormat();
  const student = useStudent(id);
  const lessons = useStudentLessons(id);
  const next = useUpcoming(id, 3);
  const syllabus = useSyllabus({ studentId: id });
  const assessments = useAssessments(id);
  const balance = useAccountBalance({ studentId: id });
  const { payMode } = useSettings();
  // Every section's data is in before anything shows, so sections never pop in and push the rest down.
  if (student === undefined || !lessons || !next || !syllabus || !assessments) return <Screen section="students"><Loading /></Screen>;
  if (student === null) return <Screen section="students"><NotFound /></Screen>;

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
          <AvatarButton label={t('avatar.edit')} onClick={() => openModal(`/avatar?studentId=${id}`)}>
            <Avatar name={student.name} avatar={student.avatar} seed={student.id} color={student.color} size={80} />
          </AvatarButton>
        }
        title={student.name}
        subtitle={[student.subject, student.archived ? t('people.archived') : ''].filter(Boolean).join(' · ')}>
        <Contacts>
          <ContactLink label={student.guardian_name || t('people.guardian')} value={student.guardian_contact} />
          <ContactLink label={t('people.student')} value={student.contact} />
        </Contacts>
        {stats.length ? <StatPill>{stats.join(' · ')}</StatPill> : null}
        <ActionRow>
          <Action primary icon="plus" label={t('common.logLesson')} onClick={() => openModal(`/log?studentId=${id}`)} />
          {payMode === 'payday' ? null : <Action icon="credit-card" label={t('people.actions.payment')} onClick={() => openModal(`/payment?studentId=${id}`)} />}
          <Action icon="file-text" label={t('people.actions.report')} onClick={() => openModal(`/report/${id}`)} />
          <Action icon="edit-2" label={t('common.actions.edit')} onClick={() => openModal(`/student-form?id=${id}`)} />
        </ActionRow>
      </DetailHeader>

      {last ? (
        <Section title={t('people.leftOff.title')} icon="flag" tint="students">
          <Card className={styles.last}>
            <Text variant="small" tone="muted">
              {f.relativeDay(last.date)} · {f.duration(last.duration_min)}
            </Text>
            <Text variant="bodyStrong">{last.topic || t('people.lessons.noTopic')}</Text>
            {last.notes ? <Text tone="muted" className={styles.lines}>{last.notes}</Text> : null}
            {last.homework ? (
              <div className={styles.hw}>
                <Text className={styles.lines}>
                  <Text variant="bodyStrong">{t('people.leftOff.homework')}: </Text>
                  {last.homework}
                </Text>
                <div className={styles.chips}>
                  {(['done', 'partial', 'missed'] as const).map((s) => (
                    <Chip key={s} label={t(`capture.hw.${s}`)} selected={last.homework_status === s} onClick={() => setHw(last.homework_status === s ? null : s)} />
                  ))}
                </div>
              </div>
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
