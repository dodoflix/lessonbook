import { useState } from 'react';
import { useSearchParams } from 'react-router';

import { remove, save, transaction, useFirst, useQuery } from '@/db/db';
import type { Group, GroupBilling, Student } from '@/db/schema';
import { parseMoney } from '@/domain/money';
import { typedAmount } from '@/features/money/amount';
import { FormBody, LifecycleSection, RateField, SubjectField } from '@/features/people/ui';
import { useT } from '@/i18n';
import { compareNames } from '@/i18n/search';
import { closeModal, navigate } from '@/nav';
import { Avatar, Button, closeSheet, confirm, Field, IdentityPicker, MultiSelect, Notice, Row, Segmented, Sheet, Stack, Text } from '@/ui/kit';

export function GroupForm() {
  const t = useT();
  const id = useSearchParams()[0].get('id') ?? undefined;
  const existing = useFirst<Group>('SELECT * FROM groups WHERE id = ? AND deleted = 0', [id ?? '']);
  const count = useQuery<{ n: number }>('SELECT COUNT(*) AS n FROM groups WHERE deleted = 0');
  const studentRows = useQuery<Student>('SELECT * FROM students WHERE deleted = 0 AND archived = 0');
  const students = studentRows && [...studentRows].sort((a, b) => compareNames(a.name, b.name));
  const members = useQuery<{ student_id: string }>('SELECT student_id FROM group_members WHERE group_id = ? AND deleted = 0', [id ?? '']);
  const lessons = useQuery<{ n: number }>('SELECT COUNT(*) AS n FROM lessons WHERE deleted = 0 AND group_id = ?', [id ?? '']);
  if (existing === undefined || !count || !students || !members || !lessons) return null; // the sheet appears once, fully formed
  if (id && !existing) return <Sheet title={t('people.notFound.title')} onClose={closeModal}>{null}</Sheet>;
  return <Body initial={existing} nextColor={count[0].n} students={students} memberIds={members.map((m) => m.student_id)} hasLessons={lessons[0].n > 0} />;
}

function Body({ initial, nextColor, students, memberIds, hasLessons }: { initial: Group | null; nextColor: number; students: Student[]; memberIds: string[]; hasLessons: boolean }) {
  const t = useT();
  const [name, setName] = useState(initial?.name ?? '');
  const [subject, setSubject] = useState(initial?.subject ?? '');
  const [color, setColor] = useState(initial?.color ?? nextColor % 8);
  const [rate, setRate] = useState(initial?.rate_cents != null ? typedAmount(initial.rate_cents) : '');
  const [billing, setBilling] = useState<GroupBilling>(initial?.billing ?? 'group');
  const [picked, setPicked] = useState(new Set(memberIds));
  const [busy, setBusy] = useState(false);
  const [more, setMore] = useState(false);

  const rateCents = parseMoney(rate);
  const rateBad = rate.trim() !== '' && rateCents === null;
  const canSave = name.trim() !== '' && !rateBad;
  // Lessons keep the mode they were logged in, so a switch only reaches future ones; say so before and after the choice.
  const switching = !!initial && hasLessons && billing !== initial.billing;
  const submit = async () => {
    if (!canSave || busy) return;
    if (switching && !(await confirm({ title: t('people.form.billingChangeTitle'), body: t('people.form.billingChange'), confirmLabel: t('people.form.billingChangeConfirm') }))) return;
    // Same rule as removing a member on the detail page: with lessons on record, charges can change.
    if (hasLessons && memberIds.some((sid) => !picked.has(sid)) && !(await confirm({ title: t('people.group.removeManyTitle'), body: t('people.group.removeBody'), confirmLabel: t('people.group.removeConfirm'), danger: true }))) return;
    setBusy(true);
    let id = initial?.id ?? '';
    await transaction(async () => {
      id = await save('groups', { id: initial?.id, name: name.trim(), subject: subject.trim(), color, rate_cents: rateCents, billing, ...(initial ? {} : { notes: '', archived: 0 as const }) });
      for (const sid of picked) if (!memberIds.includes(sid)) await save('group_members', { id: `${id}:${sid}`, group_id: id, student_id: sid });
      for (const sid of memberIds) if (!picked.has(sid)) await remove('group_members', `${id}:${sid}`);
    });
    if (initial) closeSheet();
    else navigate(`/students/group/${id}`, { replace: true });
  };

  return (
    <Sheet
      stable="phone"
      title={initial ? t('people.form.editGroup') : t('people.form.newGroup')}
      onClose={closeModal}
      primary={{ label: t('common.actions.save'), onPress: submit, disabled: !canSave, loading: busy }}>
      <FormBody onSubmit={submit}>
        <Field placeholder={t('people.form.groupName')} aria-label={t('people.form.groupName')} value={name} onChangeText={setName} autoFocus autoCapitalize="words" enterKeyHint="done" />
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
          <Text tone="muted">{t('people.form.noStudents')}</Text>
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
            {switching ? <Notice tone="accent" icon="info">{t('people.form.billingChange')}</Notice> : null}
            <RateField value={rate} onChange={setRate} invalid={rateBad} />
            <IdentityPicker value={color} onChange={setColor} label={t('people.form.color')} />
          </>
        ) : (
          <Row>
            <Button kind="ghost" icon="plus" label={t('people.form.more')} onClick={() => setMore(true)} />
          </Row>
        )}
        {initial ? <LifecycleSection kind="group" id={initial.id} row={initial} /> : null}
      </FormBody>
    </Sheet>
  );
}
