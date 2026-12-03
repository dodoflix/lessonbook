import { useState } from 'react';
import { View } from 'react-native';

import { remove, save } from '@/db/db';
import type { Assessment } from '@/db/schema';
import { today } from '@/domain/dates';
import { useFormat } from '@/domain/format';
import { useT } from '@/i18n';
import { Button, Capped, Card, Field, ListRow, Section, Text } from '@/ui/kit';
import { space, useTheme } from '@/ui/theme';

import { useAssessments } from './data';
import { num, scorePct, scoreTrend } from './logic';

const parse = (s: string) => Number(s.trim().replace(',', '.'));
const BAR = 40;

/** Assessments with inline add/edit, a percentage per score and a minimal bar trend. */
export function ScoresSection({ studentId }: { studentId: string }) {
  const t = useT();
  const f = useFormat();
  const { c, sections } = useTheme();
  const rows = useAssessments(studentId);
  const [editing, setEditing] = useState<'new' | string | null>(null);
  if (!rows) return null;

  const chrono = [...rows].reverse().slice(-8);
  const pcts = chrono.map(scorePct);
  const trend = scoreTrend(rows.slice().reverse().map(scorePct));
  const form = (a?: Assessment) => <ScoreForm key={a?.id ?? 'new'} studentId={studentId} initial={a} defaultMax={rows[0]?.max_score} onDone={() => setEditing(null)} />;

  return (
    <Section
      title={t('people.scores.title')}
      icon="award"
      tint="students"
      action={editing === null ? <Button kind="ghost" icon="plus" label={t('people.scores.add')} onPress={() => setEditing('new')} /> : undefined}
    >
      {editing === 'new' ? form() : null}
      {!rows.length && editing !== 'new' ? <Text color={c.muted}>{t('people.scores.empty')}</Text> : null}
      {pcts.length > 1 ? (
        <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 6, height: BAR, marginBottom: space.xs }} accessibilityElementsHidden>
          {pcts.map((p, i) => (
            <View
              key={chrono[i].id}
              style={{ flex: 1, maxWidth: 28, height: Math.max(3, (Math.min(p, 100) / 100) * BAR), borderRadius: 6, backgroundColor: i === pcts.length - 1 ? sections.students.solid : c.border }}
            />
          ))}
          {trend ? (
            <Text variant="small" color={trend === 'up' ? c.success : trend === 'down' ? c.warning : c.muted} style={{ marginLeft: space.sm }}>
              {t(`people.scores.trend.${trend}`)}
            </Text>
          ) : null}
        </View>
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
                onPress={() => setEditing(a.id)}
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
  const [score, setScore] = useState(initial ? String(initial.score) : '');
  const [max, setMax] = useState(String(initial?.max_score ?? defaultMax ?? 100));
  const valid = score.trim() !== '' && Number.isFinite(parse(score)) && parse(max) > 0 && /^\d{4}-\d{2}-\d{2}$/.test(date);

  const submit = async () => {
    if (!valid) return;
    await save('assessments', { id: initial?.id, student_id: studentId, title: title.trim(), date, score: parse(score), max_score: parse(max), notes: initial?.notes ?? '' });
    onDone();
  };

  return (
    <Card style={{ gap: space.md, marginBottom: space.sm }}>
      <Field label={t('people.scores.titleLabel')} value={title} onChangeText={setTitle} placeholder={t('people.scores.titlePlaceholder')} autoFocus onSubmitEditing={submit} />
      <View style={{ flexDirection: 'row', gap: space.md }}>
        <View style={{ flex: 1 }}>
          <Field label={t('people.scores.score')} value={score} onChangeText={setScore} keyboardType="decimal-pad" onSubmitEditing={submit} />
        </View>
        <View style={{ flex: 1 }}>
          <Field label={t('people.scores.max')} value={max} onChangeText={setMax} keyboardType="decimal-pad" onSubmitEditing={submit} />
        </View>
      </View>
      <Field label={t('people.scores.date')} value={date} onChangeText={setDate} placeholder="YYYY-MM-DD" autoCapitalize="none" onSubmitEditing={submit} />
      <View style={{ flexDirection: 'row', gap: space.sm }}>
        <Button kind="primary" label={t('common.actions.save')} disabled={!valid} onPress={submit} style={{ flex: 1 }} />
        <Button label={t('common.actions.cancel')} onPress={onDone} />
        {initial ? (
          <Button
            kind="danger"
            icon="trash-2"
            label={t('common.actions.delete')}
            onPress={async () => {
              await remove('assessments', initial.id);
              onDone();
            }}
          />
        ) : null}
      </View>
    </Card>
  );
}
