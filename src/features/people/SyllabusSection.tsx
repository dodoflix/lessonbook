import { useState } from 'react';
import { Pressable, View } from 'react-native';

import { remove, save } from '@/db/db';
import { today } from '@/domain/dates';
import { useFormat } from '@/domain/format';
import { useT } from '@/i18n';
import { Button, Capped, Field, Icon, IconButton, Section, Text } from '@/ui/kit';
import { space, useTheme } from '@/ui/theme';

import { type Owner, ownerColumn, ownerId, useSyllabus } from './data';
import { positionBetween, syllabusProgress } from './logic';
import { ProgressBar } from './ui';

/** Ordered topics for a student or group: tick off when covered, add inline, reorder in edit mode. */
export function SyllabusSection({ owner }: { owner: Owner }) {
  const t = useT();
  const f = useFormat();
  const { c } = useTheme();
  const items = useSyllabus(owner);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState('');
  if (!items) return null;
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
      action={items.length ? <Button kind="ghost" size="md" label={editing ? t('common.actions.done') : t('common.actions.edit')} onPress={() => setEditing(!editing)} /> : undefined}
    >
      {items.length ? (
        <View style={{ gap: space.sm, marginBottom: space.sm }}>
          <Text variant="small" color={c.muted} tabular>
            {t('people.syllabus.progress', { covered: progress.covered, total: progress.total })}
          </Text>
          <ProgressBar ratio={progress.ratio} />
        </View>
      ) : (
        <Text color={c.muted} style={{ marginBottom: space.sm }}>
          {t('people.syllabus.empty')}
        </Text>
      )}
      <Capped items={items} limit={12}>
        {(shown) =>
          shown.map((item, i) => (
            <View key={item.id} style={{ flexDirection: 'row', alignItems: 'center', minHeight: 48, gap: space.xs }}>
              <Pressable
                accessibilityRole="checkbox"
                accessibilityLabel={item.title}
                accessibilityState={{ checked: !!item.covered_on }}
                onPress={() => save('syllabus_items', { id: item.id, covered_on: item.covered_on ? null : today(), lesson_id: null })}
                style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: space.md, minHeight: 48 }}
              >
                <Icon name={item.covered_on ? 'check-square' : 'square'} size={22} color={item.covered_on ? c.accent : c.faint} />
                <View style={{ flex: 1 }}>
                  <Text color={item.covered_on ? c.muted : c.text}>{item.title}</Text>
                  {item.covered_on ? (
                    <Text variant="caption" color={c.muted}>
                      {t('people.syllabus.coveredOn', { date: f.date(item.covered_on) })}
                    </Text>
                  ) : null}
                </View>
              </Pressable>
              {editing ? (
                <>
                  <IconButton icon="arrow-up" label={t('people.syllabus.moveUp')} disabled={i === 0} onPress={() => move(i, -1)} />
                  <IconButton icon="arrow-down" label={t('people.syllabus.moveDown')} disabled={i === items.length - 1} onPress={() => move(i, 1)} />
                  <IconButton icon="trash-2" label={t('people.syllabus.remove', { title: item.title })} color={c.danger} onPress={() => remove('syllabus_items', item.id)} />
                </>
              ) : null}
            </View>
          ))
        }
      </Capped>
      <View style={{ flexDirection: 'row', gap: space.sm, alignItems: 'center', marginTop: space.sm }}>
        <View style={{ flex: 1 }}>
          <Field value={draft} onChangeText={setDraft} onSubmitEditing={add} placeholder={t('people.syllabus.add')} returnKeyType="done" submitBehavior="submit" />
        </View>
        <IconButton icon="plus" label={t('people.syllabus.addLabel')} disabled={!draft.trim()} onPress={add} />
      </View>
    </Section>
  );
}
