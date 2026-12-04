import { useState } from 'react';

import { remove, save } from '@/db/db';
import type { Assessment } from '@/db/schema';
import { today } from '@/domain/dates';
import { useFormat } from '@/domain/format';
import { localeTag, useT } from '@/i18n';
import { Button, Capped, Card, DateField, Field, ListRow, Section, Text } from '@/ui/kit';

import { num, scorePct, scoreTrend } from './logic';
import styles from './sections.module.css';

const parse = (s: string) => Number(s.trim().replace(',', '.'));
const BAR = 40;
/** A score as typed in the active language ("7,5" tr), no grouping; `parse` reads it back. */
const typed = (n: number) => n.toLocaleString(localeTag(), { useGrouping: false, maximumFractionDigits: 4 });

/** Assessments (loaded by the screen) with inline add/edit, a percentage per score and a minimal bar trend. */
export function ScoresSection({ studentId, rows }: { studentId: string; rows: Assessment[] }) {
  const t = useT();
  const f = useFormat();
  const [editing, setEditing] = useState<'new' | string | null>(null);

  const chrono = [...rows].reverse().slice(-8);
  const pcts = chrono.map(scorePct);
  const trend = scoreTrend(rows.slice().reverse().map(scorePct));
  const form = (a?: Assessment) => <ScoreForm key={a?.id ?? 'new'} studentId={studentId} initial={a} defaultMax={rows[0]?.max_score} onDone={() => setEditing(null)} />;

  return (
    <Section
      title={t('people.scores.title')}
      icon="award"
      tint="students"
      action={editing === null ? <Button kind="ghost" icon="plus" label={t('people.scores.add')} onClick={() => setEditing('new')} /> : undefined}>
      {editing === 'new' ? form() : null}
      {pcts.length > 1 ? (
        <div className={styles.trend} aria-hidden>
          {pcts.map((p, i) => (
            <span key={chrono[i].id} className={[styles.bar, i === pcts.length - 1 && styles.last].filter(Boolean).join(' ')} style={{ height: Math.max(3, (Math.min(p, 100) / 100) * BAR) }} />
          ))}
          {trend ? (
            <Text variant="small" tone={trend === 'up' ? 'success' : trend === 'down' ? 'warning' : 'muted'} className={styles.trendNote}>
              {t(`people.scores.trend.${trend}`)}
            </Text>
          ) : null}
        </div>
      ) : null}
      <Capped items={rows} limit={5}>
        {(shown) =>
          shown.map((a) =>
            editing === a.id ? (
              form(a)
            ) : (
              <ListRow
                key={a.id}
                title={a.title || t('people.scores.untitled')}
                subtitle={f.date(a.date)}
                onClick={() => setEditing(a.id)}
                trailing={
                  <Text tabular>
                    {t('people.scores.of', { score: num(a.score), max: num(a.max_score) })} · {t('people.percent', { value: Math.round(scorePct(a)) })}
                  </Text>
                }
              />
            ),
          )
        }
      </Capped>
    </Section>
  );
}

function ScoreForm({ studentId, initial, defaultMax, onDone }: { studentId: string; initial?: Assessment; defaultMax?: number; onDone: () => void }) {
  const t = useT();
  const [title, setTitle] = useState(initial?.title ?? '');
  const [date, setDate] = useState(initial?.date ?? today());
  const [score, setScore] = useState(initial ? typed(initial.score) : '');
  const [max, setMax] = useState(typed(initial?.max_score ?? defaultMax ?? 100));
  const valid = score.trim() !== '' && Number.isFinite(parse(score)) && parse(max) > 0;

  const submit = async () => {
    if (!valid) return;
    await save('assessments', { id: initial?.id, student_id: studentId, title: title.trim(), date, score: parse(score), max_score: parse(max), notes: initial?.notes ?? '' });
    onDone();
  };

  return (
    <Card className={styles.formCard}>
      <form
        className={styles.form}
        onSubmit={(e) => {
          e.preventDefault();
          void submit();
        }}>
        <Field value={title} onChangeText={setTitle} placeholder={t('people.scores.titlePlaceholder')} aria-label={t('people.scores.titlePlaceholder')} autoFocus />
        <div className={styles.pair}>
          <Field label={t('people.scores.score')} value={score} onChangeText={setScore} inputMode="decimal" />
          <Field label={t('people.scores.max')} value={max} onChangeText={setMax} inputMode="decimal" />
        </div>
        <DateField aria-label={t('people.scores.date')} value={date} onChange={setDate} />
        <div className={styles.buttons}>
          <Button type="submit" kind="primary" label={t('common.actions.save')} disabled={!valid} />
          <Button label={t('common.actions.cancel')} onClick={onDone} />
          {initial ? (
            <Button
              kind="danger"
              icon="trash-2"
              label={t('common.actions.delete')}
              onClick={async () => {
                await remove('assessments', initial.id);
                onDone();
              }}
            />
          ) : null}
        </div>
      </form>
    </Card>
  );
}
