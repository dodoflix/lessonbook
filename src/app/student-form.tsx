import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { save, useFirst, useQuery } from '@/db/db';
import { useSettings } from '@/db/settings';
import type { Student } from '@/db/schema';
import { useFormat } from '@/domain/format';
import { parseMoney } from '@/domain/money';
import { AvatarCreator } from '@/features/avatar/AvatarCreator';
import { avatarFromSeed, parseAvatar, randomAvatar, serializeAvatar } from '@/features/avatar/spec';
import { deleteStudent } from '@/features/people/data';
import { ConfirmDelete, SubjectField, Swatches } from '@/features/people/ui';
import { useT } from '@/i18n';
import { Avatar, Button, Field, Sheet, Text } from '@/ui/kit';
import { space, useTheme } from '@/ui/theme';

const close = () => router.back();

export default function StudentForm() {
  const t = useT();
  const { id } = useLocalSearchParams<{ id?: string }>();
  const existing = useFirst<Student>('SELECT * FROM students WHERE id = ? AND deleted = 0', [id ?? '']);
  const count = useQuery<{ n: number }>('SELECT COUNT(*) AS n FROM students WHERE deleted = 0');
  if (existing === undefined || !count) return <Sheet title="…" onClose={close}>{null}</Sheet>;
  if (id && !existing) return <Sheet title={t('people.notFound.title')} onClose={close}>{null}</Sheet>;
  return <Body initial={existing} nextColor={count[0].n} />;
}

function Body({ initial, nextColor }: { initial: Student | null; nextColor: number }) {
  const t = useT();
  const f = useFormat();
  const { c, palette } = useTheme();
  const { currency, defaultRateCents, billingUnit } = useSettings();
  const lesson = billingUnit === 'lesson';
  const [name, setName] = useState(initial?.name ?? '');
  const [subject, setSubject] = useState(initial?.subject ?? '');
  const [color, setColor] = useState(initial?.color ?? nextColor % palette.length);
  const [rate, setRate] = useState(initial?.rate_cents != null ? String(initial.rate_cents / 100) : '');
  const [guardianName, setGuardianName] = useState(initial?.guardian_name ?? '');
  const [guardianContact, setGuardianContact] = useState(initial?.guardian_contact ?? '');
  const [contact, setContact] = useState(initial?.contact ?? '');
  const [notes, setNotes] = useState(initial?.notes ?? '');
  const [more, setMore] = useState(!!(initial && (initial.guardian_name || initial.guardian_contact || initial.contact || initial.notes)));
  const [busy, setBusy] = useState(false);
  const [spec, setSpec] = useState(() => parseAvatar(initial?.avatar) ?? (initial ? avatarFromSeed(initial.id) : randomAvatar()));
  const [custom, setCustom] = useState(false);

  const rateCents = parseMoney(rate);
  const rateBad = rate.trim() !== '' && rateCents === null;
  const canSave = name.trim() !== '' && !rateBad;

  const submit = async () => {
    if (!canSave || busy) return;
    setBusy(true);
    const id = await save('students', {
      id: initial?.id,
      name: name.trim(),
      subject: subject.trim(),
      color,
      avatar: serializeAvatar(spec),
      rate_cents: rateCents,
      guardian_name: guardianName.trim(),
      guardian_contact: guardianContact.trim(),
      contact: contact.trim(),
      notes: notes.trim(),
      ...(initial ? {} : { archived: 0 as const }),
    });
    if (initial) router.back();
    else router.replace({ pathname: '/students/[id]', params: { id } });
  };

  return (
    <Sheet
      title={initial ? t('people.form.editStudent') : t('people.form.newStudent')}
      onClose={close}
      primary={{ label: t('common.actions.save'), onPress: submit, disabled: !canSave, loading: busy }}>
      {custom ? (
        <>
          <AvatarCreator value={spec} onChange={setSpec} />
          <Button kind="ghost" icon="check" label={t('common.actions.done')} onPress={() => setCustom(false)} style={{ alignSelf: 'center' }} />
        </>
      ) : (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.lg }}>
          <Avatar name={name} avatar={serializeAvatar(spec)} size={72} />
          <View style={{ flex: 1, flexDirection: 'row', flexWrap: 'wrap', gap: space.sm }}>
            <Button icon="shuffle" label={t('avatar.randomize')} onPress={() => setSpec(randomAvatar())} />
            <Button kind="ghost" icon="edit-2" label={t('avatar.customize')} onPress={() => setCustom(true)} />
          </View>
        </View>
      )}
      <Field label={t('people.form.name')} value={name} onChangeText={setName} autoFocus autoCapitalize="words" onSubmitEditing={submit} returnKeyType="done" />
      <SubjectField value={subject} onChange={setSubject} />
      <View style={{ gap: space.sm }}>
        <Text variant="label" color={c.muted}>
          {t('people.form.color')}
        </Text>
        <Swatches value={color} onChange={setColor} />
      </View>
      <Field
        label={t(lesson ? 'money.rate.perLesson' : 'people.form.rate')}
        value={rate}
        onChangeText={setRate}
        keyboardType="decimal-pad"
        placeholder={defaultRateCents > 0 ? t(lesson ? 'money.rate.defaultLesson' : 'people.form.rateDefault', { rate: f.money(defaultRateCents, currency) }) : t('people.form.rateNone')}
        error={rateBad ? t('people.form.rateInvalid') : undefined}
        hint={rate.trim() === '' ? undefined : t(lesson ? 'money.rate.hintLesson' : 'people.form.ratePer')}
      />
      {more ? (
        <>
          <Field label={t('people.form.guardianName')} value={guardianName} onChangeText={setGuardianName} autoCapitalize="words" />
          <Field label={t('people.form.guardianContact')} value={guardianContact} onChangeText={setGuardianContact} autoCapitalize="none" keyboardType="email-address" />
          <Field label={t('people.form.studentContact')} value={contact} onChangeText={setContact} autoCapitalize="none" keyboardType="email-address" />
          <Field label={t('people.form.notes')} value={notes} onChangeText={setNotes} multiline />
        </>
      ) : (
        <Button kind="ghost" icon="chevron-down" label={t('people.form.more')} onPress={() => setMore(true)} style={{ alignSelf: 'flex-start' }} />
      )}
      {initial ? (
        <View style={{ gap: space.md, marginTop: space.md }}>
          <Button
            icon={initial.archived ? 'rotate-ccw' : 'archive'}
            label={initial.archived ? t('people.form.restoreStudent') : t('people.form.archiveStudent')}
            onPress={async () => {
              await save('students', { id: initial.id, archived: initial.archived ? 0 : 1 });
              router.back();
            }}
          />
          <Text variant="small" color={c.muted}>
            {initial.archived ? t('people.form.restoreHint') : t('people.form.archiveHint')}
          </Text>
          <ConfirmDelete
            label={t('people.form.deleteStudent')}
            warning={t('people.form.deleteStudentWarning', { name: initial.name })}
            onConfirm={async () => {
              await deleteStudent(initial.id);
              router.replace('/students');
            }}
          />
        </View>
      ) : null}
    </Sheet>
  );
}
