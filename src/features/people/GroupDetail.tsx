import { router } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { save, remove, useQuery } from '@/db/db';
import { useSettings } from '@/db/settings';
import type { Student } from '@/db/schema';
import { useFormat } from '@/domain/format';
import { ScheduleSection } from '@/features/calendar/ScheduleSection';
import { useUpcoming } from '@/features/calendar/occurrences';
import { useAccountBalance } from '@/features/money/balance';
import { useT } from '@/i18n';
import { compareNames } from '@/i18n/search';
import { Avatar, Button, Capped, IconButton, ListRow, Picker, Screen, Section, Text } from '@/ui/kit';
import { resolveRate } from '@/domain/money';
import { space, useTheme } from '@/ui/theme';

import { useGroup, useGroupAttendance, useGroupLessons, useGroupMembers, useSyllabus } from './data';
import { Action, ActionRow, BalanceSection, DetailHeader, Loading, NotFound } from './DetailBits';
import { LessonsSection } from './LessonsSection';
import { attendanceStats } from './logic';
import { SyllabusSection } from './SyllabusSection';

export function GroupDetail({ id }: { id: string }) {
  const t = useT();
  const f = useFormat();
  const { c } = useTheme();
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
  // Every section's data is in before anything shows, so sections never pop in and push the rest down.
  if (group === undefined || !lessons || !members || !attendance || !next || !syllabus) return <Loading />;
  if (group === null) return <NotFound />;

  const rateCents = resolveRate(null, group, defaultRateCents);
  const billing = group.billing === 'group' ? t('people.group.billingGroup') : t('people.group.billingEach');
  const memberIds = members.map((m) => m.id);
  const open = (sid: string) => router.push({ pathname: '/students/[id]', params: { id: sid } });

  return (
    <Screen section="students">
      <DetailHeader
        avatar={<Avatar name={group.name} color={group.color} size={56} group />}
        title={group.name}
        subtitle={[group.subject, group.archived ? t('people.archived') : ''].filter(Boolean).join(' · ')}>
        <Text variant="small" color={c.muted} tabular>
          {rateCents > 0 ? `${billing} · ${t('people.group.rate', { rate: f.money(rateCents, currency) })}` : billing}
        </Text>
        <ActionRow>
          <Action primary icon="plus" label={t('common.logLesson')} onPress={() => router.push({ pathname: '/log', params: { groupId: id } })} />
          {group.billing === 'group' && payMode !== 'payday' ? <Action icon="credit-card" label={t('people.actions.payment')} onPress={() => router.push({ pathname: '/payment', params: { groupId: id } })} /> : null}
          <Action icon="edit-2" label={t('common.actions.edit')} onPress={() => router.push({ pathname: '/group-form', params: { id } })} />
        </ActionRow>
      </DetailHeader>

      <Section
        title={t('people.group.members')}
        icon="users"
        tint="students"
        action={<Button kind="ghost" icon="user-plus" label={t('people.group.addStudent')} onPress={() => setAdding(true)} />}>
        <Capped items={members} limit={8}>
          {(shown) =>
            shown.map((m) => {
              const s = attendanceStats(attendance.filter((a) => a.student_id === m.id).map((a) => a.status));
              return (
                <View key={m.id} style={{ flexDirection: 'row', alignItems: 'center' }}>
                  <View style={{ flex: 1 }}>
                    <ListRow
                      title={m.name}
                      subtitle={s.rate !== null ? t('people.group.attendance', { attended: s.attended, total: s.total, pct: t('people.percent', { value: Math.round(s.rate * 100) }) }) : undefined}
                      leading={<Avatar name={m.name} avatar={m.avatar} seed={m.id} color={m.color} />}
                      onPress={() => open(m.id)}
                    />
                  </View>
                  <IconButton icon="user-minus" label={t('people.group.remove', { name: m.name })} onPress={() => remove('group_members', `${id}:${m.id}`)} />
                </View>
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
          onSelect={(sid) => (memberIds.includes(sid) ? remove('group_members', `${id}:${sid}`) : save('group_members', { id: `${id}:${sid}`, group_id: id, student_id: sid }))}
        />
      </Section>

      <ScheduleSection owner={{ groupId: id }} next={next} />
      <SyllabusSection owner={{ groupId: id }} items={syllabus} />
      <LessonsSection lessons={lessons} />

      {group.billing === 'group' && balance && (balance.billedCents || balance.paidCents) ? <BalanceSection balance={balance} /> : null}
    </Screen>
  );
}
