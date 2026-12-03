import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { remove, save, transaction, useFirst, useQuery } from '@/db/db';
import { useSettings } from '@/db/settings';
import type { Group, GroupBilling, Student } from '@/db/schema';
import { useFormat } from '@/domain/format';
import { parseMoney } from '@/domain/money';
import { deleteGroup } from '@/features/people/data';
import { ConfirmDelete, SubjectField, Swatches } from '@/features/people/ui';
import { useT } from '@/i18n';
import { compareNames } from '@/i18n/search';
import { Avatar, Button, Field, MultiSelect, Segmented, Sheet, Text } from '@/ui/kit';
import { space, useTheme } from '@/ui/theme';

const close = () => router.back();

export default function GroupForm() {
  const t = useT();
  const { id } = useLocalSearchParams<{ id?: string }>();
  const existing = useFirst<Group>('SELECT * FROM groups WHERE id = ? AND deleted = 0', [id ?? '']);
  const count = useQuery<{ n: number }>('SELECT COUNT(*) AS n FROM groups WHERE deleted = 0');
  const studentRows = useQuery<Student>('SELECT * FROM students WHERE deleted = 0 AND archived = 0');
  const students = studentRows && [...studentRows].sort((a, b) => compareNames(a.name, b.name));
  const members = useQuery<{ student_id: string }>('SELECT student_id FROM group_members WHERE group_id = ? AND deleted = 0', [id ?? '']);
  if (existing === undefined || !count || !students || !members) return null; // the sheet appears once, fully formed
  if (id && !existing) return <Sheet title={t('people.notFound.title')} onClose={close}>{null}</Sheet>;
  return <Body initial={existing} nextColor={count[0].n} students={students} memberIds={members.map((m) => m.student_id)} />;
}

function Body({ initial, nextColor, students, memberIds }: { initial: Group | null; nextColor: number; students: Student[]; memberIds: string[] }) {
  const t = useT();
  const f = useFormat();
  const { c, palette } = useTheme();
  const { currency, defaultRateCents, billingUnit } = useSettings();
  const lesson = billingUnit === 'lesson';
  const [name, setName] = useState(initial?.name ?? '');
  const [subject, setSubject] = useState(initial?.subject ?? '');
  const [color, setColor] = useState(initial?.color ?? nextColor % palette.length);
  const [rate, setRate] = useState(initial?.rate_cents != null ? String(initial.rate_cents / 100) : '');
  const [billing, setBilling] = useState<GroupBilling>(initial?.billing ?? 'group');
  const [picked, setPicked] = useState(new Set(memberIds));
  const [busy, setBusy] = useState(false);
  const [more, setMore] = useState(false);

  const rateCents = parseMoney(rate);
  const rateBad = rate.trim() !== '' && rateCents === null;
  const canSave = name.trim() !== '' && !rateBad;
  const submit = async () => {
    if (!canSave || busy) return;
    setBusy(true);
    let id = initial?.id ?? '';
    await transaction(async () => {
      id = await save('groups', { id: initial?.id, name: name.trim(), subject: subject.trim(), color, rate_cents: rateCents, billing, ...(initial ? {} : { notes: '', archived: 0 as const }) });
      for (const sid of picked) if (!memberIds.includes(sid)) await save('group_members', { id: `${id}:${sid}`, group_id: id, student_id: sid });
      for (const sid of memberIds) if (!picked.has(sid)) await remove('group_members', `${id}:${sid}`);
    });
    if (initial) router.back();
    else router.replace({ pathname: '/students/group/[id]', params: { id } });
  };

  return (
    <Sheet
      title={initial ? t('people.form.editGroup') : t('people.form.newGroup')}
      onClose={close}
      primary={{ label: t('common.actions.save'), onPress: submit, disabled: !canSave, loading: busy }}>
      <Field
        placeholder={t('people.form.groupName')}
        accessibilityLabel={t('people.form.groupName')}
        value={name}
        onChangeText={setName}
        autoFocus
        autoCapitalize="words"
        onSubmitEditing={submit}
        returnKeyType="done"
      />
      <SubjectField value={subject} onChange={setSubject} />
      {students.length ? (
        <MultiSelect
          title={t('people.group.members')}
          placeholder={t('people.group.addStudent')}
          values={[...picked]}
          onChange={(ids) => setPicked(new Set(ids))}
          options={students.map((s) => ({
            value: s.id,
            label: s.name,
            subtitle: s.subject || undefined,
            leading: <Avatar name={s.name} avatar={s.avatar} seed={s.id} color={s.color} size={36} />,
          }))}
        />
      ) : (
        <Text color={c.muted}>{t('people.form.noStudents')}</Text>
      )}
      {more ? (
        <>
          <Segmented
            value={billing}
            onChange={setBilling}
            options={[
              { value: 'group', label: t('people.form.billingGroup') },
              { value: 'per_student', label: t('people.form.billingEach') },
            ]}
          />
          <Field
            label={t(lesson ? 'money.rate.perLesson' : 'people.form.rate')}
            value={rate}
            onChangeText={setRate}
            keyboardType="decimal-pad"
            placeholder={defaultRateCents > 0 ? t(lesson ? 'money.rate.defaultLesson' : 'people.form.rateDefault', { rate: f.money(defaultRateCents, currency) }) : t('people.form.rateNone')}
            error={rateBad ? t('people.form.rateInvalid') : undefined}
          />
          <View style={{ gap: space.sm }}>
            <Text variant="label" color={c.muted}>
              {t('people.form.color')}
            </Text>
            <Swatches value={color} onChange={setColor} />
          </View>
          {initial ? (
            <View style={{ gap: space.md, marginTop: space.md }}>
              <Button
                icon={initial.archived ? 'rotate-ccw' : 'archive'}
                label={initial.archived ? t('people.form.restoreGroup') : t('people.form.archiveGroup')}
                onPress={async () => {
                  await save('groups', { id: initial.id, archived: initial.archived ? 0 : 1 });
                  router.back();
                }}
              />
              <ConfirmDelete
                label={t('people.form.deleteGroup')}
                warning={t('people.form.deleteGroupWarning', { name: initial.name })}
                onConfirm={async () => {
                  await deleteGroup(initial.id);
                  router.replace('/students');
                }}
              />
            </View>
          ) : null}
        </>
      ) : (
        <Button kind="ghost" icon="plus" label={t('people.form.more')} onPress={() => setMore(true)} style={{ alignSelf: 'flex-start' }} />
      )}
    </Sheet>
  );
}
