import { useState } from 'react';

import { remove, save } from '@/db/db';
import type { SyllabusItem } from '@/db/schema';
import { today } from '@/domain/dates';
import { useFormat } from '@/domain/format';
import { useT } from '@/i18n';
import { Button, Capped, Field, Icon, IconButton, Section, Text } from '@/ui/kit';

import { type Owner, ownerColumn, ownerId } from './data';
import { positionBetween, syllabusProgress } from './logic';
import styles from './sections.module.css';
import { ProgressBar } from './ui';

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
      {items.length ? (
        <div className={styles.syllabusHead}>
          <Text variant="small" tone="muted" tabular>
            {t('people.syllabus.progress', { covered: progress.covered, total: progress.total })}
          </Text>
          <ProgressBar ratio={progress.ratio} label={t('people.syllabus.title')} />
        </div>
      ) : null}
      <Capped items={items} limit={12}>
        {(shown) =>
          shown.map((item, i) => (
            <div key={item.id} className={styles.item}>
              <button
                type="button"
                className={styles.tick}
                aria-pressed={!!item.covered_on}
                onClick={() => save('syllabus_items', { id: item.id, covered_on: item.covered_on ? null : today(), lesson_id: null })}>
                <span className={styles.box}>
                  <Icon name={item.covered_on ? 'check-square' : 'square'} size={22} />
                </span>
                <span className={styles.itemText}>
                  <span className={styles.title}>{item.title}</span>
                  {item.covered_on ? (
                    <Text variant="caption" tone="muted">
                      {t('people.syllabus.coveredOn', { date: f.date(item.covered_on) })}
                    </Text>
                  ) : null}
                </span>
              </button>
              {editing ? (
                <>
                  <IconButton icon="arrow-up" label={t('people.syllabus.moveUp')} disabled={i === 0} onClick={() => move(i, -1)} />
                  <IconButton icon="arrow-down" label={t('people.syllabus.moveDown')} disabled={i === items.length - 1} onClick={() => move(i, 1)} />
                  <IconButton icon="trash-2" label={t('people.syllabus.remove', { title: item.title })} color="var(--danger)" onClick={() => remove('syllabus_items', item.id)} />
                </>
              ) : null}
            </div>
          ))
        }
      </Capped>
      <form
        className={styles.add}
        onSubmit={(e) => {
          e.preventDefault();
          void add();
        }}>
        <Field value={draft} onChangeText={setDraft} placeholder={t('people.syllabus.add')} aria-label={t('people.syllabus.add')} enterKeyHint="done" />
        <IconButton type="submit" icon="plus" label={t('people.syllabus.addLabel')} disabled={!draft.trim()} />
      </form>
    </Section>
  );
}
