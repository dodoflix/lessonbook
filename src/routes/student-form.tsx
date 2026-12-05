import { useState } from 'react';
import { useSearchParams } from 'react-router';

import { save, useFirst, useQuery } from '@/db/db';
import type { Student } from '@/db/schema';
import { parseMoney } from '@/domain/money';
import { typedAmount } from '@/features/money/amount';
import { AvatarCreator, randomAvatar } from '@/features/avatar';
import { avatarFromSeed, parseAvatar, serializeAvatar } from '@/features/avatar/spec';
import { FormBody, LifecycleSection, RateField, SubjectField } from '@/features/people/ui';
import { useT } from '@/i18n';
import { closeModal, navigate } from '@/nav';
import { Avatar, AvatarButton, Button, closeSheet, Field, Fill, IconButton, IdentityPicker, Row, Sheet, Stack } from '@/ui/kit';

export function StudentForm() {
  const t = useT();
  const id = useSearchParams()[0].get('id') ?? undefined;
  const existing = useFirst<Student>('SELECT * FROM students WHERE id = ? AND deleted = 0', [id ?? '']);
  const count = useQuery<{ n: number }>('SELECT COUNT(*) AS n FROM students WHERE deleted = 0');
  if (existing === undefined || !count) return null; // the sheet appears once, fully formed
  if (id && !existing) return <Sheet title={t('people.notFound.title')} onClose={closeModal}>{null}</Sheet>;
  return <Body initial={existing} nextColor={count[0].n} />;
}

function Body({ initial, nextColor }: { initial: Student | null; nextColor: number }) {
  const t = useT();
  const [name, setName] = useState(initial?.name ?? '');
  const [subject, setSubject] = useState(initial?.subject ?? '');
  const [color, setColor] = useState(initial?.color ?? nextColor % 8);
  const [rate, setRate] = useState(initial?.rate_cents != null ? typedAmount(initial.rate_cents) : '');
  const [guardianName, setGuardianName] = useState(initial?.guardian_name ?? '');
  const [guardianContact, setGuardianContact] = useState(initial?.guardian_contact ?? '');
  const [contact, setContact] = useState(initial?.contact ?? '');
  const [notes, setNotes] = useState(initial?.notes ?? '');
  const [more, setMore] = useState(false);
  const [busy, setBusy] = useState(false);
  const [spec, setSpec] = useState(() => parseAvatar(initial?.avatar) ?? (initial ? avatarFromSeed(initial.id) : randomAvatar(Math.random, color)));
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
    if (initial) closeSheet();
    else navigate(`/students/${id}`, { replace: true });
  };

  return (
    <Sheet
      stable="phone"
      title={initial ? t('people.form.editStudent') : t('people.form.newStudent')}
      onClose={closeModal}
      primary={{ label: t('common.actions.save'), onPress: submit, disabled: !canSave, loading: busy }}>
      <FormBody onSubmit={submit}>
        <Row gap="md">
          <AvatarButton label={t('avatar.edit')} expanded={custom} onClick={() => setCustom(!custom)}>
            <Avatar name={name || t('people.form.name')} avatar={serializeAvatar(spec)} size={56} />
          </AvatarButton>
          <Fill>
            <Field placeholder={t('people.form.name')} aria-label={t('people.form.name')} value={name} onChangeText={setName} autoFocus autoCapitalize="words" enterKeyHint="done" />
          </Fill>
          <IconButton icon="shuffle" label={t('avatar.randomize')} onClick={() => setSpec(randomAvatar(Math.random, color))} />
        </Row>
        {custom ? (
          <>
            <AvatarCreator value={spec} onChange={setSpec} identity={color} />
            <Row justify="center">
              <Button kind="ghost" icon="check" label={t('common.actions.done')} onClick={() => setCustom(false)} />
            </Row>
          </>
        ) : null}
        <SubjectField value={subject} onChange={setSubject} />
        {more ? (
          <>
            <RateField value={rate} onChange={setRate} invalid={rateBad} />
            <Field label={t('people.form.guardianName')} value={guardianName} onChangeText={setGuardianName} autoCapitalize="words" />
            <Field label={t('people.form.guardianContact')} value={guardianContact} onChangeText={setGuardianContact} autoCapitalize="none" inputMode="email" />
            <Field label={t('people.form.studentContact')} value={contact} onChangeText={setContact} autoCapitalize="none" inputMode="email" />
            <Field label={t('people.form.notes')} value={notes} onChangeText={setNotes} multiline />
            <IdentityPicker value={color} onChange={setColor} label={t('people.form.color')} />
          </>
        ) : (
          <Row>
            <Button kind="ghost" icon="plus" label={t('people.form.more')} onClick={() => setMore(true)} />
          </Row>
        )}
        {initial ? <LifecycleSection kind="student" id={initial.id} row={initial} /> : null}
      </FormBody>
    </Sheet>
  );
}
