import { save } from '@/db/db';
import type { HomeworkStatus } from '@/db/schema';
import { useSettings } from '@/db/settings';
import { useFormat } from '@/domain/format';
import { lessonsIn } from '@/domain/money';
import { useUpcoming } from '@/features/calendar/occurrences';
import { useAccountBalance } from '@/features/money/balance';
import { useT } from '@/i18n';
import { navigate, openModal } from '@/nav';
import { ActionTile, Avatar, Button, Card, Chip, DetailHeader, Loading, Notice, Row, Screen, Section, Stack, Text } from '@/ui/kit';

import { useAssessments, useStudent, useStudentLessons, useSyllabus } from './data';
import { BalanceLine, NotFound } from './DetailBits';
import { LessonsSection } from './LessonsSection';
import { useLifecycle } from './lifecycle';
import { attendanceStats, contactUrl, effectiveAttendance, homeworkRate } from './logic';
import { ScheduleSection } from './ScheduleSection';
import { ScoresSection } from './ScoresSection';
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
  const life = useLifecycle('student', id, student);
  // Every section's data is in before anything shows, so sections never pop in and push the rest down.
  if (student === undefined || !lessons || !next || !syllabus || !assessments) return <Screen section="students"><Loading /></Screen>;
  if (student === null) return <Screen section="students"><NotFound /></Screen>;

  const weights = lessons.map(lessonsIn);
  const attendance = lessons.map(effectiveAttendance);
  const att = attendanceStats(attendance, weights);
  const hw = homeworkRate(lessons.map((l) => l.homework_status));
  const last = lessons.find((l, i) => l.status === 'done' && (attendance[i] === 'present' || attendance[i] === 'late')); // a group lesson they missed did not leave them anywhere
  const stats = [
    att.rate !== null ? t('people.stats.attendance', { pct: t('people.percent', { value: Math.round(att.rate * 100) }) }) : null,
    hw !== null ? t('people.stats.homework', { pct: t('people.percent', { value: Math.round(hw * 100) }) }) : null,
    lessons.length ? t('people.stats.lessons', { count: att.attended }) : null,
  ].filter(Boolean);
  const contacts = [
    { label: student.guardian_name || t('people.guardian'), value: student.guardian_contact },
    { label: t('people.student'), value: student.contact },
  ].flatMap((c) => {
    const href = contactUrl(c.value);
    return href ? [{ ...c, href }] : [];
  });
  const setHw = (status: HomeworkStatus | null) => save('lessons', { id: last!.id, homework_status: status });

  return (
    <Screen section="students">
      <DetailHeader
        backTo="/students"
        avatar={<Avatar name={student.name} avatar={student.avatar} seed={student.id} color={student.color} size={72} />}
        avatarAction={{ label: t('avatar.edit'), onPress: () => openModal(`/avatar?studentId=${id}`) }}
        title={student.name}
        subtitle={[student.subject, student.archived ? t('people.archived') : ''].filter(Boolean).join(' · ')}
        balance={<BalanceLine balance={balance} />}
        contacts={contacts}
        summary={stats.length ? stats.join(' · ') : undefined}
        actions={
          <>
            <ActionTile primary icon="plus" label={t('common.logLesson')} onClick={() => openModal(`/log?studentId=${id}`)} />
            {payMode === 'payday' ? null : <ActionTile icon="credit-card" label={t('people.actions.payment')} onClick={() => openModal(`/payment?studentId=${id}`)} />}
            <ActionTile icon="file-text" label={t('people.actions.report')} onClick={() => openModal(`/report/${id}`)} />
            <ActionTile icon="edit-2" label={t('common.actions.edit')} onClick={() => openModal(`/student-form?id=${id}`)} />
          </>
        }
        secondary={
          <>
            <ActionTile icon="download" label={t('money.export.title')} onClick={() => openModal(`/export?studentId=${id}`)} />
            {life.archived ? <ActionTile icon="rotate-ccw" label={t('people.actions.restore')} onClick={() => void life.restore()} /> : <ActionTile icon="archive" label={t('people.actions.archive')} onClick={() => void life.archive()} />}
            <ActionTile danger icon="trash-2" label={t('common.actions.delete')} disabled={!life.canDelete} hint={life.canDelete ? undefined : life.blockedReason} onClick={async () => (await life.remove()) && navigate('/students', { replace: true })} />
          </>
        }
      />
      {life.archived ? (
        <Stack padTop="md">
          <Notice tone="muted" icon="archive" action={<Button kind="ghost" icon="rotate-ccw" label={t('people.form.restoreStudent')} onClick={() => void life.restore()} />}>
            {t('people.lifecycle.archivedNotice')}
          </Notice>
        </Stack>
      ) : null}

      {last ? (
        <Section title={t('people.leftOff.title')} icon="flag" tint="students">
          <Card>
            <Stack gap="md">
              <Stack gap="xs">
                <Text variant="small" tone="muted">
                  {f.relativeDay(last.date)} · {f.duration(last.duration_min)}
                </Text>
                <Text variant="bodyStrong">{last.topic || t('people.lessons.noTopic')}</Text>
                {last.notes ? (
                  <Text tone="muted" breakAnywhere>
                    {last.notes}
                  </Text>
                ) : null}
              </Stack>
              {last.homework ? (
                <Stack gap="sm">
                  <Text breakAnywhere>
                    <Text variant="bodyStrong">{t('people.leftOff.homework')}: </Text>
                    {last.homework}
                  </Text>
                  <Row wrap>
                    {(['done', 'partial', 'missed'] as const).map((s) => (
                      <Chip key={s} label={t(`capture.hw.${s}`)} selected={last.homework_status === s} onClick={() => setHw(last.homework_status === s ? null : s)} />
                    ))}
                  </Row>
                </Stack>
              ) : null}
            </Stack>
          </Card>
        </Section>
      ) : null}

      {life.archived ? null : <ScheduleSection owner={{ studentId: id }} next={next} />}
      <SyllabusSection owner={{ studentId: id }} items={syllabus} />
      <LessonsSection lessons={lessons.filter((l) => l !== last)} />
      <ScoresSection studentId={id} rows={assessments} />
    </Screen>
  );
}
