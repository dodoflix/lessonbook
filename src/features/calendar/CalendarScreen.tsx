import { router } from 'expo-router';
import { use, useEffect, useRef, useState } from 'react';
import { Pressable, ScrollView, type ScrollViewInstance, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { addDays, fromISODate, isoWeekday, startOfWeek, today } from '@/domain/dates';
import { useFormat } from '@/domain/format';
import { type Owner, useOwners } from '@/features/capture/data';
import { useT } from '@/i18n';
import { Button, EmptyState, HeaderGlow, Icon, IconButton, Loading, Segmented, TabBarInset, Text } from '@/ui/kit';
import { radius, space, useLayout, useTheme } from '@/ui/theme';

import { restoreOccurrence } from './actions';
import { layoutLanes } from './layout';
import { endTimeOf, findConflicts, hhmm, minutes, type Occurrence, occurrenceState, useOccurrences } from './occurrences';
import { exportIcs } from './share';
import { type Now, OccurrenceCard } from './ui';
import { useNow } from './useNow';

type View_ = 'week' | 'agenda';

const openSession = (o: Occurrence) => router.push({ pathname: '/session', params: { key: o.key, date: o.date } });
const complete = (o: Occurrence) => router.push({ pathname: '/log', params: { eventKey: o.key, date: o.date } });
const schedule = (date: string, time?: string) => router.push({ pathname: '/session', params: { new: '1', date, ...(time ? { time } : null) } });

export function CalendarScreen() {
  const t = useT();
  const f = useFormat();
  const { c, palette, sections } = useTheme();
  const { wide } = useLayout();
  const insets = useSafeAreaInsets();
  const bottom = use(TabBarInset);
  const owners = useOwners();
  const now = useNow();
  const [anchor, setAnchor] = useState(today());
  const [picked, setPicked] = useState<View_ | null>(null);
  const view: View_ = wide ? (picked ?? 'week') : 'agenda';
  const weekStart = startOfWeek(anchor);
  const days = Array.from({ length: 7 }, (_, i) => addDays(weekStart, i));
  const occs = useOccurrences(weekStart, days[6]);
  const scroller = useRef<ScrollViewInstance>(null);
  const pending = useRef<string | null>(today());
  const ys = useRef(new Map<string, number>());

  // Jump to `date`; `target` is the day to scroll to (a new week starts at its first day).
  const go = (date: string, target = date) => {
    pending.current = target;
    setAnchor(date);
    const y = ys.current.get(target);
    if (y !== undefined && startOfWeek(date) === weekStart) scroller.current?.scrollTo({ y: Math.max(0, y - space.md), animated: true });
  };

  const maxWidth = view === 'week' ? 1240 : 784;
  const pad = wide ? space.xxl : space.lg;
  const hue = sections.calendar;
  const byOwner = new Map<string, Owner>((owners ?? []).map((o) => [o.id, o]));
  const items = (occs ?? []).filter((o) => byOwner.has((o.studentId ?? o.groupId)!));
  const conflicts = findConflicts(items);
  const owner = (o: Occurrence) => byOwner.get((o.studentId ?? o.groupId)!)!;

  const header = (
    <View style={{ width: '100%', maxWidth, alignSelf: 'center', paddingHorizontal: pad, paddingTop: (wide ? space.xl : space.md) + (wide ? 0 : insets.top), gap: space.md }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm }}>
        <View style={{ flex: 1 }}>
          <Text variant={wide ? 'display' : 'title'} accessibilityRole="header">
            {t('calendar.title')}
          </Text>
          <Text color={c.muted}>{f.month(anchor)}</Text>
        </View>
        <IconButton icon="download" label={t('calendar.export')} onPress={() => void exportIcs()} />
        <Button kind="primary" icon="plus" label={t('calendar.schedule')} onPress={() => schedule(anchor)} />
      </View>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm }}>
        <IconButton icon="chevron-left" label={t('calendar.prevWeek')} onPress={() => go(addDays(anchor, -7), addDays(weekStart, -7))} />
        <Button label={t('common.days.today')} onPress={() => go(today())} disabled={anchor === today()} />
        <IconButton icon="chevron-right" label={t('calendar.nextWeek')} onPress={() => go(addDays(anchor, 7), addDays(weekStart, 7))} />
        <View style={{ flex: 1 }} />
        {wide ? (
          <View style={{ width: 220 }}>
            <Segmented<View_>
              value={view}
              onChange={setPicked}
              options={[
                { value: 'week', label: t('calendar.view.week') },
                { value: 'agenda', label: t('calendar.view.agenda') },
              ]}
            />
          </View>
        ) : null}
      </View>
      {view === 'agenda' ? (
        <View style={{ flexDirection: 'row', gap: space.xs }}>
          {days.map((d) => {
            const mine = items.filter((o) => o.date === d && o.status === 'scheduled');
            const on = d === anchor;
            return (
              <Pressable
                key={d}
                accessibilityRole="button"
                accessibilityLabel={`${f.relativeDay(d)}, ${t('calendar.sessionCount', { count: mine.length })}`}
                accessibilityState={{ selected: on }}
                onPress={() => go(d)}
                style={{ flex: 1, alignItems: 'center', gap: 2, paddingVertical: space.sm, minHeight: 64, borderRadius: radius.md, backgroundColor: on ? hue.solid : 'transparent', borderWidth: 1.5, borderColor: d === today() && !on ? hue.fg : 'transparent' }}>
                <Text variant="caption" color={on ? hue.ink : c.muted}>
                  {f.weekday(isoWeekday(d), 'short')}
                </Text>
                <Text variant="bodyStrong" tabular color={on ? hue.ink : c.text}>
                  {fromISODate(d).getDate()}
                </Text>
                <View style={{ flexDirection: 'row', gap: 3, height: 6 }}>
                  {mine.slice(0, 3).map((o) => (
                    <View key={o.key} style={{ width: 5, height: 5, borderRadius: 3, backgroundColor: on ? hue.ink : palette[owner(o).color % palette.length].fg }} />
                  ))}
                </View>
              </Pressable>
            );
          })}
        </View>
      ) : null}
    </View>
  );

  return (
    <View style={{ flex: 1, backgroundColor: c.bg, overflow: 'hidden' }}>
      <HeaderGlow section="calendar" />
      {header}
      {!owners || !occs ? (
        <Loading />
      ) : view === 'week' ? (
        <WeekGrid days={days} items={items} conflicts={conflicts} owners={byOwner} now={now} bottom={bottom + insets.bottom} maxWidth={maxWidth} pad={pad} />
      ) : (
        <ScrollView ref={scroller} style={{ flex: 1 }} contentContainerStyle={{ paddingBottom: space.xxxl + bottom + insets.bottom }} keyboardShouldPersistTaps="handled">
          <View style={{ width: '100%', maxWidth, alignSelf: 'center', paddingHorizontal: pad }}>
            {owners.length === 0 ? <EmptyState icon="calendar" title={t('calendar.empty.title')} body={t('calendar.empty.body')} /> : null}
            {days.map((d, di) => {
              const mine = items.filter((o) => o.date === d);
              return (
                <View
                  key={d}
                  style={{ marginTop: space.lg, gap: space.sm }}
                  onLayout={(e) => {
                    ys.current.set(d, e.nativeEvent.layout.y);
                    if (pending.current === d) {
                      pending.current = null;
                      scroller.current?.scrollTo({ y: Math.max(0, e.nativeEvent.layout.y - space.md), animated: false });
                    }
                  }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm, minHeight: 36 }}>
                    <Text variant="heading" color={d === today() ? hue.fg : c.text} style={{ flex: 1 }}>
                      {f.relativeDay(d)}
                    </Text>
                    {mine.length ? (
                      <Text variant="small" color={c.muted}>
                        {t('calendar.sessionCount', { count: mine.filter((o) => o.status === 'scheduled').length })}
                      </Text>
                    ) : null}
                    <IconButton icon="plus" label={t('calendar.addOn', { date: f.relativeDay(d) })} onPress={() => schedule(d)} />
                  </View>
                  {mine.length ? (
                    mine.map((o, i) => (
                      <OccurrenceCard
                        key={o.key}
                        occ={o}
                        owner={owner(o)}
                        now={now}
                        conflict={conflicts.has(o.key)}
                        index={di + i}
                        onPress={() => openSession(o)}
                        onComplete={() => complete(o)}
                        onRestore={() => void restoreOccurrence(o)}
                      />
                    ))
                  ) : (
                    <Text color={c.faint}>{t('calendar.nothing')}</Text>
                  )}
                </View>
              );
            })}
          </View>
        </ScrollView>
      )}
    </View>
  );
}

const HOUR = 56;
const GUTTER = 72;

function WeekGrid({ days, items, conflicts, owners, now, bottom, maxWidth, pad }: { days: string[]; items: Occurrence[]; conflicts: Set<string>; owners: Map<string, Owner>; now: Now; bottom: number; maxWidth: number; pad: number }) {
  const t = useT();
  const f = useFormat();
  const { c, palette, sections } = useTheme();
  const timed = items.filter((o) => o.startTime);
  const startH = Math.min(8, ...timed.map((o) => Math.floor(minutes(o.startTime!) / 60)));
  const endH = Math.min(24, Math.max(18, ...timed.map((o) => Math.ceil((minutes(o.startTime!) + o.durationMin) / 60))));
  const height = (endH - startH) * HOUR;
  const top = (min: number) => ((min - startH * 60) / 60) * HOUR;
  const hue = sections.calendar;
  // Start near the current time (or the first session of the week) instead of midnight.
  const focus = days.includes(now.date) ? minutes(now.time) : timed.length ? Math.min(...timed.map((o) => minutes(o.startTime!))) : 8 * 60;
  const scroller = useRef<ScrollViewInstance>(null);
  useEffect(() => {
    scroller.current?.scrollTo({ y: Math.max(0, top(focus) - HOUR), animated: false });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [days[0]]);

  return (
    <View style={{ flex: 1, width: '100%', maxWidth, alignSelf: 'center', paddingHorizontal: pad, marginTop: space.md }}>
      <View style={{ flexDirection: 'row', paddingLeft: GUTTER }}>
        {days.map((d) => (
          <View key={d} style={{ flex: 1, alignItems: 'center', paddingVertical: space.sm }}>
            <Text variant="caption" color={d === today() ? hue.fg : c.muted}>
              {f.weekday(isoWeekday(d), 'short')}
            </Text>
            <View style={{ minWidth: 34, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center', backgroundColor: d === today() ? hue.solid : 'transparent' }}>
              <Text variant="bodyStrong" tabular color={d === today() ? hue.ink : c.text}>
                {fromISODate(d).getDate()}
              </Text>
            </View>
          </View>
        ))}
      </View>
      <ScrollView ref={scroller} style={{ flex: 1 }} contentContainerStyle={{ paddingTop: space.sm, paddingBottom: space.xxxl + bottom }}>
        <View style={{ flexDirection: 'row', height }}>
          <View style={{ width: GUTTER }}>
            {Array.from({ length: endH - startH }, (_, i) => (
              <Text key={i} numberOfLines={1} variant="caption" color={c.faint} tabular style={{ position: 'absolute', top: i * HOUR - 8, right: space.sm }}>
                {f.time(hhmm((startH + i) * 60))}
              </Text>
            ))}
          </View>
          {days.map((d) => {
            const mine = timed.filter((o) => o.date === d);
            const lanes = layoutLanes(mine.map((o) => ({ start: minutes(o.startTime!), end: minutes(o.startTime!) + o.durationMin })));
            const isToday = d === today();
            return (
              <View key={d} style={{ flex: 1, borderLeftWidth: 1, borderLeftColor: c.border, backgroundColor: isToday ? hue.bg : 'transparent' }}>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={t('calendar.addOn', { date: f.relativeDay(d) })}
                  onPress={(e) => {
                    const ne = e.nativeEvent as unknown as { locationY?: number; offsetY?: number };
                    const y = ne.locationY ?? ne.offsetY ?? 0;
                    schedule(d, hhmm(startH * 60 + Math.floor(((y / HOUR) * 60) / 30) * 30));
                  }}
                  style={StyleSheet.absoluteFill}
                />
                {Array.from({ length: endH - startH }, (_, i) => (
                  <View key={i} pointerEvents="none" style={{ position: 'absolute', left: 0, right: 0, top: i * HOUR, height: 1, backgroundColor: c.border }} />
                ))}
                {isToday && minutes(now.time) >= startH * 60 && minutes(now.time) <= endH * 60 ? (
                  <View pointerEvents="none" style={{ position: 'absolute', left: 0, right: 0, top: top(minutes(now.time)), height: 2, backgroundColor: c.danger }} />
                ) : null}
                {mine.map((o, i) => {
                  const ow = owners.get((o.studentId ?? o.groupId)!)!;
                  const p = palette[ow.color % palette.length];
                  const state = occurrenceState(o, now.date, now.time);
                  const cancelled = state === 'cancelled';
                  const h = Math.max((o.durationMin / 60) * HOUR - 2, 22);
                  const { lane, lanes: n } = lanes[i];
                  return (
                    <View key={o.key} style={{ position: 'absolute', top: top(minutes(o.startTime!)) + 1, height: h, left: `${(lane / n) * 100}%`, width: `${100 / n}%`, padding: 1 }}>
                      <Pressable
                        accessibilityRole="button"
                        accessibilityLabel={`${ow.name}, ${f.time(o.startTime!)}–${f.time(endTimeOf(o.startTime!, o.durationMin))}, ${t(`calendar.state.${state}`)}`}
                        onPress={() => openSession(o)}
                        style={(s) => [{ flex: 1, overflow: 'hidden', paddingHorizontal: 6, paddingVertical: 3, borderRadius: radius.sm, backgroundColor: p.bg, borderLeftWidth: 4, borderLeftColor: p.fg, borderWidth: conflicts.has(o.key) ? 1.5 : 0, borderColor: c.warning, opacity: cancelled ? 0.55 : 1 }, (s as { pressed: boolean }).pressed && { opacity: 0.75 }]}>
                        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 3 }}>
                          {state === 'done' ? <Icon name="check" size={12} color={c.success} /> : null}
                          <Text variant="caption" numberOfLines={1} style={[{ flex: 1 }, cancelled && { textDecorationLine: 'line-through' }]}>
                            {ow.name}
                          </Text>
                        </View>
                        {h >= 40 ? (
                          <Text variant="caption" color={c.muted} tabular numberOfLines={1}>
                            {f.time(o.startTime!)}
                          </Text>
                        ) : null}
                      </Pressable>
                    </View>
                  );
                })}
              </View>
            );
          })}
        </View>
      </ScrollView>
    </View>
  );
}
