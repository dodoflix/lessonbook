import type { ReactNode } from 'react';

import { useQuery } from '@/db/db';
import { loadSampleData, useHasSampleData } from '@/db/sample';
import type { Lesson } from '@/db/schema';
import { useSettings } from '@/db/settings';
import { addDays, isoWeekday, startOfWeek, today } from '@/domain/dates';
import { useFormat } from '@/domain/format';
import { pickUpNext, useOccurrences } from '@/features/calendar/occurrences';
import { useNow } from '@/features/calendar/useNow';
import { type Owner, ownerId, useOwners } from '@/features/capture/data';
import { AgendaRow, LessonRow } from '@/features/capture/rows';
import { agendaFor, weekSummary } from '@/features/capture/schedule';
import { UpNext } from '@/features/capture/UpNext';
import { openLog } from '@/features/capture/util';
import { useLedger } from '@/features/money/balance';
import { useT } from '@/i18n';
import { navigate, openModal } from '@/nav';
import { InstallButton, InstallHint } from '@/pwa/Install';
import { SettingsLink } from '@/shell/SettingsLink';
import { Button, Capped, Card, Divider, EmptyState, Icon, IconBadge, Loading, Reveal, Screen, Section, Text, useLayout } from '@/ui/kit';

import styles from './today.module.css';

/** Today: greeting, up next, today's agenda, recent lessons. Keep <SettingsLink/> in the header actions (phone-only teacher avatar). */
export function Today() {
  const t = useT();
  const f = useFormat();
  const { wide } = useLayout();
  const settings = useSettings();
  const owners = useOwners();
  const hasSample = useHasSampleData();
  const clock = useNow();
  const now = today();
  const since = [startOfWeek(now), addDays(now, -6)].sort()[0];

  const occs = useOccurrences(now, now);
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
  const ledger = useLedger();

  const hour = new Date().getHours();
  const greeting = t(hour < 12 ? 'capture.greeting.morning' : hour < 18 ? 'capture.greeting.afternoon' : 'capture.greeting.evening');
  const name = settings.teacherName.trim();
  // Phone: a short greeting so the title never wraps under the header buttons.
  const title = name ? (wide ? t('capture.greeting.withName', { greeting, name }) : t('common.greetingShort', { name })) : greeting;
  const subtitle = `${f.weekday(isoWeekday(now))}, ${f.date(now, 'long')}`;
  const page = (body: ReactNode) => (
    <Screen title={title} subtitle={subtitle} section="today" actions={
        <>
          <InstallButton variant="header" />
          <SettingsLink />
        </>
      } width="dashboard">
      {body}
    </Screen>
  );

  if (!owners || !occs || !lessons || !lastTopics || !ledger) return page(<Loading />);

  if (owners.length === 0) {
    return page(
      <EmptyState
        icon="book-open"
        tint="today"
        title={t('capture.today.emptyTitle')}
        action={
          <div className={styles.actions}>
            <Button kind="primary" size="lg" icon="user-plus" label={t('capture.today.addStudent')} onClick={() => openModal('/student-form')} />
            {hasSample ? null : <Button kind="ghost" label={t('capture.today.trySample')} onClick={() => void loadSampleData()} />}
          </div>
        }
      />,
    );
  }

  const byId = new Map<string, Owner>(owners.map((o) => [o.id, o]));
  const last = new Map(lastTopics.map((r) => [r.oid, r.topic]));
  const agenda = agendaFor(
    occs.filter((o) => byId.has((o.studentId ?? o.groupId)!)),
    lessons.filter((l) => byId.has(ownerId(l))),
    now,
  );
  const upNext = pickUpNext(occs, clock.date, clock.time);
  const upOwner = upNext && byId.get((upNext.studentId ?? upNext.groupId)!);
  // The Up next card shows its session, so the list below leaves it out.
  const rest = upNext && upOwner ? agenda.filter((item) => item.key !== upNext.key) : agenda;
  const weekEnd = addDays(startOfWeek(now), 6);
  const week = weekSummary(lessons.filter((l) => l.date >= startOfWeek(now) && l.date <= weekEnd && byId.has(ownerId(l))), ledger.charges);
  const earlier = lessons.filter((l) => l.date < now && l.date >= addDays(now, -6) && byId.has(ownerId(l)));
  const summary = [t('capture.today.lessonCount', { count: week.count }), week.cents > 0 ? f.money(week.cents, settings.currency) : null].filter(Boolean).join(' · ');

  const schedule = (
    <Section className={styles.sec} title={t('capture.today.scheduled')} icon="sun" tint="today" action={<Button kind="ghost" icon="calendar" label={t('calendar.open')} onClick={() => navigate('/calendar')} />}>
      {rest.length ? (
        <Card padded={false}>
          {rest.map((item, i) => (
            <Reveal key={item.key} index={i}>
              {i ? <Divider /> : null}
              <AgendaRow
                item={item}
                owner={byId.get(item.studentId ?? item.groupId!)!}
                now={clock}
                onOpen={() => (item.lesson ? openLog({ lessonId: item.lesson.id }) : openModal(`/session?${new URLSearchParams({ key: item.occurrence!.key, date: item.occurrence!.date })}`))}
                onComplete={() => openLog({ eventKey: item.occurrence!.key, date: item.occurrence!.date })}
              />
            </Reveal>
          ))}
        </Card>
      ) : (
        <Card className={styles.nothing}>
          <IconBadge icon="coffee" tint="today" size={44} />
          <Text>{t(upNext && upOwner ? 'calendar.upNext.only' : 'capture.today.nothing')}</Text>
          <Button icon="plus" label={t('capture.today.logLesson')} onClick={() => openLog()} />
        </Card>
      )}
    </Section>
  );

  const recent = earlier.length ? (
    <Section className={styles.sec} title={t('capture.today.recent')} icon="clock">
      <Capped items={earlier} limit={8}>
        {(shown) =>
          [...new Set(shown.map((l) => l.date))].map((day) => (
            <div key={day} className={styles.day}>
              <Text variant="label" tone="muted" className={styles.dayLabel}>
                {f.relativeDay(day)}
              </Text>
              <Card padded={false}>
                {shown
                  .filter((l) => l.date === day)
                  .map((l, i) => (
                    <div key={l.id}>
                      {i ? <Divider /> : null}
                      <LessonRow lesson={l} owner={byId.get(ownerId(l))!} index={i} onOpen={() => openLog({ lessonId: l.id })} />
                    </div>
                  ))}
              </Card>
            </div>
          ))
        }
      </Capped>
    </Section>
  ) : null;

  return page(
    <>
      <InstallHint />
      {week.count || week.cents ? (
        <Text variant="small" tabular as="p" className={styles.week}>
          <Icon name="trending-up" size={16} />
          {t('capture.today.week', { summary })}
        </Text>
      ) : null}
      {upNext && upOwner ? <UpNext occ={upNext} owner={upOwner} lastTopic={last.get(ownerId({ student_id: upNext.studentId, group_id: upNext.groupId }))} now={clock} /> : null}
      <div className={styles.cols}>
        {schedule}
        {recent}
      </div>
    </>,
  );
}
