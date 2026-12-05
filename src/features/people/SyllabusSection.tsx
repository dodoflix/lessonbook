import { useState } from 'react';

import { remove, save } from '@/db/db';
import type { SyllabusItem } from '@/db/schema';
import { today } from '@/domain/dates';
import { useFormat } from '@/domain/format';
import { useT } from '@/i18n';
import { Button, Capped, CheckRow, confirm, Field, Fill, IconButton, Progress, Row, Section, Stack, Text } from '@/ui/kit';

import { type Owner, ownerColumn, ownerId } from './data';
import { positionBetween, syllabusProgress } from './logic';

/** Ordered topics for a student or group (loaded by the screen): tick off when covered, add inline, reorder in edit mode. */
export function SyllabusSection({ owner, items }: { owner: Owner; items: SyllabusItem[] }) {
  const t = useT();
  const f = useFormat();
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState('');
  const progress = syllabusProgress(items);

  const add = async () => {
    const title = draft.trim();
    if (!title) return;
    setDraft('');
    await save('syllabus_items', {
      student_id: null,
      group_id: null,
      [ownerColumn(owner)]: ownerId(owner),
      title,
      position: positionBetween(items.at(-1)?.position),
      covered_on: null,
      lesson_id: null,
    });
  };
  const move = (i: number, dir: -1 | 1) => {
    const [a, b] = dir < 0 ? [items[i - 2], items[i - 1]] : [items[i + 1], items[i + 2]];
    return save('syllabus_items', { id: items[i].id, position: positionBetween(a?.position, b?.position) });
  };

  return (
    <Section
      title={t('people.syllabus.title')}
      icon="check-square"
      tint="students"
      action={items.length ? <Button kind="ghost" label={editing ? t('common.actions.done') : t('common.actions.edit')} onClick={() => setEditing(!editing)} /> : undefined}>
      <Stack gap="sm">
        {items.length ? (
          <Stack gap="sm">
            <Text variant="small" tone="muted" tabular>
              {t('people.syllabus.progress', { covered: progress.covered, total: progress.total })}
            </Text>
            <Progress ratio={progress.ratio} label={t('people.syllabus.title')} />
          </Stack>
        ) : null}
        <Stack gap="none">
          <Capped items={items} limit={12}>
            {(shown) =>
              shown.map((item, i) => (
                <CheckRow
                  key={item.id}
                  title={item.title}
                  checked={!!item.covered_on}
                  onChange={() => save('syllabus_items', { id: item.id, covered_on: item.covered_on ? null : today(), lesson_id: null })}
                  detail={item.covered_on ? t('people.syllabus.coveredOn', { date: f.date(item.covered_on) }) : undefined}
                  trailing={
                    editing ? (
                      <>
                        <IconButton icon="arrow-up" label={t('people.syllabus.moveUp')} disabled={i === 0} onClick={() => move(i, -1)} />
                        <IconButton icon="arrow-down" label={t('people.syllabus.moveDown')} disabled={i === items.length - 1} onClick={() => move(i, 1)} />
                        <IconButton icon="trash-2" label={t('people.syllabus.remove', { title: item.title })} tone="danger" onClick={async () => (await confirm({ title: t('people.syllabus.removeTitle', { title: item.title }), confirmLabel: t('common.actions.delete'), danger: true })) && remove('syllabus_items', item.id)} />
                      </>
                    ) : undefined
                  }
                />
              ))
            }
          </Capped>
        </Stack>
        <Row
          as="form"
          onSubmit={(e) => {
            e.preventDefault();
            void add();
          }}>
          <Fill>
            <Field value={draft} onChangeText={setDraft} placeholder={t('people.syllabus.add')} aria-label={t('people.syllabus.add')} enterKeyHint="done" />
          </Fill>
          <IconButton type="submit" icon="plus" label={t('people.syllabus.addLabel')} disabled={!draft.trim()} />
        </Row>
      </Stack>
    </Section>
  );
}
