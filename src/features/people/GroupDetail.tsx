import { useState } from 'react';

import { remove, save, useQuery } from '@/db/db';
import type { Student } from '@/db/schema';
import { useSettings } from '@/db/settings';
import { useFormat } from '@/domain/format';
import { lessonsIn, resolveRate } from '@/domain/money';
import { useUpcoming } from '@/features/calendar/occurrences';
import { useAccountBalance } from '@/features/money/balance';
import { useT } from '@/i18n';
import { compareNames } from '@/i18n/search';
import { navigate, openModal } from '@/nav';
import { OwnerAvatar } from './OwnerAvatar';
import { ActionTile, Avatar, Button, Capped, confirm, DetailHeader, Fill, IconButton, ListRow, Loading, Notice, Picker, Row, Screen, Section, Stack } from '@/ui/kit';

import { useGroup, useGroupAttendance, useGroupLessons, useGroupMembers, useSyllabus } from './data';
import { BalanceLine, NotFound } from './DetailBits';
import { LessonsSection } from './LessonsSection';
import { useLifecycle } from './lifecycle';
import { attendanceStats, effectiveAttendance } from './logic';
import { ScheduleSection } from './ScheduleSection';
import { SyllabusSection } from './SyllabusSection';

export function GroupDetail({ id }: { id: string }) {
  const t = useT();
  const f = useFormat();
  const { currency, defaultRateCents, payMode } = useSettings();
  const group = useGroup(id);
  const lessons = useGroupLessons(id);
  const members = useGroupMembers(id);
  const attendance = useGroupAttendance(id);
  const next = useUpcoming(id, 3);
  const syllabus = useSyllabus({ groupId: id });
  const balance = useAccountBalance({ groupId: id });
  const everyoneRows = useQuery<Student>('SELECT * FROM students WHERE deleted = 0 AND archived = 0');
  const everyone = everyoneRows && [...everyoneRows].sort((a, b) => compareNames(a.name, b.name));
  const [adding, setAdding] = useState(false);
  const life = useLifecycle('group', id, group);
  // Every section's data is in before anything shows, so sections never pop in and push the rest down.
  if (group === undefined || !lessons || !members || !attendance || !next || !syllabus) return <Screen section="students"><Loading /></Screen>;
  if (group === null) return <Screen section="students"><NotFound /></Screen>;

  const rateCents = resolveRate(null, group, defaultRateCents);
  // Switching to per-student billing leaves earlier whole-group lessons on the group's own account, which stays visible and payable while it has history.
  const groupAccount = group.billing === 'group' || !!(balance && (balance.billedCents || balance.paidCents));
  const billing = group.billing === 'group' ? t('people.group.billingGroup') : t('people.group.billingEach');
  const memberIds = members.map((m) => m.id);
  // Membership decides who is charged for the group's lessons, so with lessons on record taking someone out asks first.
  const dropMember = async (studentId: string, name: string) => {
    if (lessons.length && !(await confirm({ title: t('people.group.removeTitle', { name }), body: t('people.group.removeBody'), confirmLabel: t('people.group.removeConfirm'), danger: true }))) return;
    await remove('group_members', `${id}:${studentId}`);
  };

  return (
    <Screen section="students">
      <DetailHeader
        backTo="/students"
        avatar={<OwnerAvatar name={group.name} seed={group.id} color={group.color} size={72} group />}
        title={group.name}
        subtitle={[group.subject, group.archived ? t('people.archived') : ''].filter(Boolean).join(' · ')}
        balance={groupAccount ? <BalanceLine balance={balance} /> : null}
        summary={rateCents > 0 ? `${billing} · ${t('people.group.rate', { rate: f.money(rateCents, currency) })}` : billing}
        actions={
          <>
            <ActionTile primary icon="plus" label={t('common.logLesson')} onClick={() => openModal(`/log?groupId=${id}`)} />
            {groupAccount && payMode !== 'payday' ? <ActionTile icon="credit-card" label={t('people.actions.payment')} onClick={() => openModal(`/payment?groupId=${id}`)} /> : null}
            <ActionTile icon="edit-2" label={t('common.actions.edit')} onClick={() => openModal(`/group-form?id=${id}`)} />
          </>
        }
        secondary={
          <>
            <ActionTile icon="download" label={t('money.export.title')} onClick={() => openModal(`/export?groupId=${id}`)} />
            {life.archived ? <ActionTile icon="rotate-ccw" label={t('people.actions.restore')} onClick={() => void life.restore()} /> : <ActionTile icon="archive" label={t('people.actions.archive')} onClick={() => void life.archive()} />}
            <ActionTile danger icon="trash-2" label={t('common.actions.delete')} disabled={!life.canDelete} hint={life.canDelete ? undefined : life.blockedReason} onClick={async () => (await life.remove()) && navigate('/students', { replace: true })} />
          </>
        }
      />
      {life.archived ? (
        <Stack padTop="md">
          <Notice tone="muted" icon="archive" action={<Button kind="ghost" icon="rotate-ccw" label={t('people.form.restoreGroup')} onClick={() => void life.restore()} />}>
            {t('people.lifecycle.archivedNotice')}
          </Notice>
        </Stack>
      ) : null}

      <Section title={t('people.group.members')} icon="users" tint="students" action={<Button kind="ghost" icon="user-plus" label={t('people.group.addStudent')} onClick={() => setAdding(true)} />}>
        <Capped items={members} limit={8}>
          {(shown) =>
            shown.map((m) => {
              const mine = attendance.filter((a) => a.student_id === m.id);
              const s = attendanceStats(mine.map(effectiveAttendance), mine.map(lessonsIn));
              return (
                <Row key={m.id} gap="none">
                  <Fill>
                    <ListRow
                      title={m.name}
                      subtitle={s.rate !== null ? t('people.group.attendance', { attended: s.attended, total: s.total, pct: t('people.percent', { value: Math.round(s.rate * 100) }) }) : undefined}
                      leading={<Avatar name="" avatar={m.avatar} seed={m.id} color={m.color} />}
                      to={`/students/${m.id}`}
                    />
                  </Fill>
                  <IconButton icon="user-minus" label={t('people.group.remove', { name: m.name })} onClick={() => dropMember(m.id, m.name)} />
                </Row>
              );
            })
          }
        </Capped>
        <Picker
          open={adding}
          onClose={() => setAdding(false)}
          title={t('people.group.members')}
          multiple
          selected={memberIds}
          sections={[{ options: (everyone ?? []).map((s) => ({ value: s.id, label: s.name, subtitle: s.subject || undefined, leading: <Avatar name={s.name} avatar={s.avatar} seed={s.id} color={s.color} size={36} /> })) }]}
          onSelect={(sid) => (memberIds.includes(sid) ? dropMember(sid, members.find((m) => m.id === sid)?.name ?? '') : save('group_members', { id: `${id}:${sid}`, group_id: id, student_id: sid }))}
        />
      </Section>

      {life.archived ? null : <ScheduleSection owner={{ groupId: id }} next={next} />}
      <SyllabusSection owner={{ groupId: id }} items={syllabus} />
      <LessonsSection lessons={lessons} />
    </Screen>
  );
}
