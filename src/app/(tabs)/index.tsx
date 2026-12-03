import { router } from 'expo-router';
import { type ReactNode, use } from 'react';
import { ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useQuery } from '@/db/db';
import { loadSampleData } from '@/db/sample';
import type { GroupBilling, Lesson, Slot } from '@/db/schema';
import { useSettings } from '@/db/settings';
import { addDays, isoWeekday, startOfWeek, today } from '@/domain/dates';
import { useFormat } from '@/domain/format';
import { type Owner, ownerId, useOwners } from '@/features/capture/data';
import { AgendaRow, LessonRow } from '@/features/capture/rows';
import { agendaFor, weekSummary } from '@/features/capture/schedule';
import { useT } from '@/i18n';
import { Button, Card, Divider, EmptyState, Loading, Section, TabBarInset, Text } from '@/ui/kit';
import { space, useLayout, useTheme } from '@/ui/theme';

const logPath = (params: Record<string, string>) => router.push({ pathname: '/log', params });

function Frame({ title, subtitle, children }: { title: string; subtitle: string; children: ReactNode }) {
  const { c } = useTheme();
  const { wide, desktop } = useLayout();
  const insets = useSafeAreaInsets();
  const bottom = use(TabBarInset);
  return (
    <ScrollView style={{ flex: 1, backgroundColor: c.bg }} contentContainerStyle={{ paddingBottom: space.xxxl + bottom + insets.bottom }}>
      <View style={{ width: '100%', maxWidth: desktop ? 1080 : 784, alignSelf: 'center', paddingHorizontal: wide ? space.xxl : space.lg }}>
        <View style={{ paddingTop: (wide ? space.xxl : space.lg) + (wide ? 0 : insets.top), paddingBottom: space.sm }}>
          <Text variant={wide ? 'display' : 'title'} accessibilityRole="header">
            {title}
          </Text>
          <Text color={c.muted} style={{ marginTop: 2 }}>
            {subtitle}
          </Text>
        </View>
        {children}
      </View>
    </ScrollView>
  );
}

export default function Today() {
  const t = useT();
  const f = useFormat();
  const { c } = useTheme();
  const { desktop } = useLayout();
  const settings = useSettings();
  const owners = useOwners();
  const now = today();
  const since = [startOfWeek(now), addDays(now, -6)].sort()[0];

  const slots = useQuery<Slot>('SELECT * FROM slots WHERE deleted = 0');
  const lessons = useQuery<Lesson>(
    `SELECT * FROM lessons WHERE deleted = 0 AND date >= ? ORDER BY date DESC, COALESCE(start_time, '') DESC, created_at DESC`,
    [since],
  );
  const lastTopics = useQuery<{ oid: string; topic: string }>(
    `SELECT oid, topic FROM (
       SELECT COALESCE(student_id, group_id) AS oid, topic,
         ROW_NUMBER() OVER (PARTITION BY COALESCE(student_id, group_id) ORDER BY date DESC, created_at DESC) AS rn
       FROM lessons WHERE deleted = 0 AND status = 'done' AND topic <> '' AND date <= ?) WHERE rn = 1`,
    [now],
  );
  const attendance = useQuery<{ lesson_id: string; n: number }>(
    `SELECT a.lesson_id, SUM(a.status IN ('present', 'late')) AS n FROM attendance a JOIN lessons l ON l.id = a.lesson_id
     WHERE a.deleted = 0 AND l.deleted = 0 AND l.date >= ? GROUP BY a.lesson_id`,
    [since],
  );
  const members = useQuery<{ group_id: string; n: number }>(
    `SELECT gm.group_id, COUNT(*) AS n FROM group_members gm JOIN students s ON s.id = gm.student_id
     WHERE gm.deleted = 0 AND s.deleted = 0 AND s.archived = 0 GROUP BY gm.group_id`,
  );

  const hour = new Date().getHours();
  const greeting = t(hour < 12 ? 'capture.greeting.morning' : hour < 18 ? 'capture.greeting.afternoon' : 'capture.greeting.evening');
  const name = settings.teacherName.trim();
  const title = name ? t('capture.greeting.withName', { greeting, name }) : greeting;
  const subtitle = `${f.weekday(isoWeekday(now))}, ${f.date(now, 'long')}`;

  if (!owners || !slots || !lessons || !lastTopics || !attendance || !members) return <Loading />;

  if (owners.length === 0) {
    return (
      <Frame title={title} subtitle={subtitle}>
        <EmptyState
          icon="book-open"
          title={t('capture.today.emptyTitle')}
          body={t('capture.today.emptyBody')}
          action={
            <View style={{ gap: space.sm, alignItems: 'center' }}>
              <Button kind="primary" size="lg" icon="user-plus" label={t('capture.today.addStudent')} onPress={() => router.push('/student-form')} />
              <Button kind="ghost" label={t('capture.today.trySample')} onPress={() => void loadSampleData()} />
            </View>
          }
        />
      </Frame>
    );
  }

  const byId = new Map<string, Owner>(owners.map((o) => [o.id, o]));
  const heads = new Map(attendance.map((a) => [a.lesson_id, a.n]));
  const size = new Map(members.map((m) => [m.group_id, m.n]));
  const perStudent = (l: Lesson) => (l.group_id && byId.get(l.group_id)?.billing === ('per_student' satisfies GroupBilling) ? (heads.get(l.id) ?? size.get(l.group_id) ?? 0) : 1);

  const last = new Map(lastTopics.map((r) => [r.oid, r.topic]));
  const agenda = agendaFor(
    slots.filter((s) => byId.get(ownerId(s)) && !byId.get(ownerId(s))!.archived),
    lessons.filter((l) => byId.has(ownerId(l))),
    now,
  );
  const weekEnd = addDays(startOfWeek(now), 6);
  const week = weekSummary(lessons.filter((l) => l.date >= startOfWeek(now) && l.date <= weekEnd && byId.has(ownerId(l))), perStudent);
  const earlier = lessons.filter((l) => l.date < now && l.date >= addDays(now, -6) && byId.has(ownerId(l)));
  const days = [...new Set(earlier.map((l) => l.date))];
  const summary = [t('capture.today.lessonCount', { count: week.count }), f.duration(week.minutes), week.cents > 0 ? t('capture.today.earned', { amount: f.money(week.cents, settings.currency) }) : null].filter(Boolean).join(' · ');

  const schedule = (
    <Section
      title={t('capture.today.scheduled')}
      style={{ marginTop: space.lg }}
      action={<Button kind="ghost" icon="calendar" label={t('capture.today.timetable')} onPress={() => router.push('/timetable')} />}>
      {agenda.length ? (
        <Card padded={false}>
          {agenda.map((item, i) => {
            const owner = byId.get(item.studentId ?? item.groupId!)!;
            return (
              <View key={item.key}>
                {i ? <Divider /> : null}
                <AgendaRow
                  item={item}
                  owner={owner}
                  lastTopic={last.get(owner.id)}
                  onPress={() => (item.lesson ? logPath({ lessonId: item.lesson.id }) : logPath({ slotId: item.slot!.id, date: 'today' }))}
                />
              </View>
            );
          })}
        </Card>
      ) : (
        <View style={{ gap: space.md, alignItems: 'flex-start' }}>
          <Text color={c.muted}>{t('capture.today.nothing')}</Text>
          <Button icon="plus" label={t('capture.today.logLesson')} onPress={() => router.push('/log')} />
        </View>
      )}
    </Section>
  );

  const recent = (
    <Section title={t('capture.today.recent')} style={{ marginTop: desktop ? space.lg : space.xl }}>
      {days.length ? (
        days.map((day) => (
          <View key={day} style={{ marginBottom: space.md, gap: space.xs }}>
            <Text variant="label" color={c.muted}>
              {f.relativeDay(day)}
            </Text>
            <Card padded={false}>
              {earlier
                .filter((l) => l.date === day)
                .map((l, i) => (
                  <View key={l.id}>
                    {i ? <Divider /> : null}
                    <LessonRow lesson={l} owner={byId.get(ownerId(l))!} onPress={() => logPath({ lessonId: l.id })} />
                  </View>
                ))}
            </Card>
          </View>
        ))
      ) : (
        <Text color={c.muted}>{t('capture.today.noRecent')}</Text>
      )}
    </Section>
  );

  return (
    <Frame title={title} subtitle={subtitle}>
      {week.count || week.cents ? (
        <Text color={c.muted} tabular>
          {t('capture.today.week', { summary })}
        </Text>
      ) : null}
      {desktop ? (
        <View style={{ flexDirection: 'row', gap: space.xxl, alignItems: 'flex-start' }}>
          <View style={{ flex: 1.2, minWidth: 0 }}>{schedule}</View>
          <View style={{ flex: 1, minWidth: 0 }}>{recent}</View>
        </View>
      ) : (
        <>
          {schedule}
          {recent}
        </>
      )}
    </Frame>
  );
}
