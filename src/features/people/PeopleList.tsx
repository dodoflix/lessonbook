import { router, usePathname } from 'expo-router';
import { type ComponentRef, use, useEffect, useRef, useState } from 'react';
import { Platform, Pressable, ScrollView, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useQuery } from '@/db/db';
import { useSettings } from '@/db/settings';
import type { Group, Student } from '@/db/schema';
import { useFormat } from '@/domain/format';
import { useAccountBalance } from '@/features/money/balance';
import { useT } from '@/i18n';
import { Avatar, Button, Capped, Card, EmptyState, HeaderGlow, Icon, IconButton, ListRow, Segmented, TabBarInset, Text } from '@/ui/kit';
import { radius, space, type, useLayout, useTheme } from '@/ui/theme';

type StudentRow = Student & { last_date: string | null };
type GroupRow = Group & { members: number; last_date: string | null };

const LAST = (col: string, alias: string) => `(SELECT MAX(date) FROM lessons l WHERE l.${col} = ${alias}.id AND l.deleted = 0 AND l.status = 'done')`;

/** Students | Groups list with search and an archive toggle; the left pane on wide screens. */
export function PeopleList() {
  const t = useT();
  const f = useFormat();
  const { c, sections, shadows } = useTheme();
  const { wide } = useLayout();
  const insets = useSafeAreaInsets();
  const bottom = use(TabBarInset);
  const { currency } = useSettings();
  const pathname = usePathname();
  const selected = pathname.match(/^\/students\/(?:group\/)?([^/]+)/)?.[1];
  const [tab, setTab] = useState<'students' | 'groups'>(pathname.startsWith('/students/group/') ? 'groups' : 'students');
  const [search, setSearch] = useState('');
  const [archived, setArchived] = useState(false);
  const searchRef = useRef<ComponentRef<typeof TextInput>>(null);

  const students = useQuery<StudentRow>(`SELECT s.*, ${LAST('student_id', 's')} AS last_date FROM students s WHERE s.deleted = 0 ORDER BY s.name COLLATE NOCASE`);
  const groups = useQuery<GroupRow>(
    `SELECT g.*, ${LAST('group_id', 'g')} AS last_date,
       (SELECT COUNT(*) FROM group_members m JOIN students s ON s.id = m.student_id AND s.deleted = 0 WHERE m.group_id = g.id AND m.deleted = 0) AS members
     FROM groups g WHERE g.deleted = 0 ORDER BY g.name COLLATE NOCASE`,
  );

  useEffect(() => {
    if (Platform.OS !== 'web') return;
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement;
      if (e.key !== '/' || e.metaKey || e.ctrlKey || e.altKey || /INPUT|TEXTAREA|SELECT/.test(el.tagName) || el.isContentEditable) return;
      e.preventDefault();
      searchRef.current?.focus();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const q = search.trim().toLowerCase();
  const matches = <T extends { name: string; subject: string; archived: 0 | 1 }>(rows: T[] | undefined) =>
    (rows ?? []).filter((r) => (!q || `${r.name} ${r.subject}`.toLowerCase().includes(q)) && (archived || !r.archived || !!q));
  const rows = tab === 'students' ? matches(students) : matches(groups);
  const archivedCount = ((tab === 'students' ? students : groups) ?? []).filter((r) => r.archived).length;
  const add = () => router.push(tab === 'students' ? '/student-form' : '/group-form');
  const empty = (tab === 'students' ? students : groups)?.length === 0;

  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      <HeaderGlow section="students" />
      <ScrollView
        style={{ flex: 1 }}
        contentContainerStyle={{ paddingTop: (wide ? space.xl : space.lg) + (wide ? 0 : insets.top), paddingHorizontal: space.lg, paddingBottom: space.xxxl + bottom + insets.bottom, gap: space.md }}
        keyboardShouldPersistTaps="handled"
      >
        <View style={{ flexDirection: 'row', alignItems: 'center' }}>
          <Text variant="title" accessibilityRole="header" style={{ flex: 1 }}>
            {t('common.tabs.students')}
          </Text>
          <IconButton
            icon="plus"
            label={tab === 'students' ? t('people.list.addStudent') : t('people.list.addGroup')}
            color={sections.students.ink}
            size={24}
            style={{ backgroundColor: sections.students.solid }}
            onPress={add}
          />
        </View>
        <Segmented
          value={tab}
          onChange={setTab}
          options={[
            { value: 'students', label: t('people.list.students') },
            { value: 'groups', label: t('people.list.groups') },
          ]}
        />
        <View
          style={[
            {
              flexDirection: 'row',
              alignItems: 'center',
              gap: space.sm,
              backgroundColor: c.surface,
              borderRadius: radius.pill,
              paddingHorizontal: space.lg,
              minHeight: 48,
              borderWidth: 1,
              borderColor: c.border,
            },
            shadows.card,
          ]}
        >
          <Icon name="search" size={18} color={c.muted} />
          <TextInput
            ref={searchRef}
            value={search}
            onChangeText={setSearch}
            accessibilityLabel={t('common.actions.search')}
            placeholder={Platform.OS === 'web' && wide ? t('people.list.searchHint') : t('common.actions.search')}
            placeholderTextColor={c.faint}
            selectionColor={c.accent}
            style={[type.body, { flex: 1, color: c.text, paddingVertical: space.sm, outlineStyle: 'none' } as object]}
          />
          {search ? <IconButton icon="x" label={t('people.list.clearSearch')} size={16} onPress={() => setSearch('')} /> : null}
        </View>

        {empty ? (
          <EmptyState
            icon={tab === 'students' ? 'user-plus' : 'users'}
            tint="students"
            title={tab === 'students' ? t('people.list.noStudents') : t('people.list.noGroups')}
            body={tab === 'students' ? t('people.list.noStudentsBody') : t('people.list.noGroupsBody')}
            action={<Button kind="primary" icon="plus" label={tab === 'students' ? t('people.list.addStudent') : t('people.list.addGroup')} onPress={add} />}
          />
        ) : rows.length === 0 && (students || groups) ? (
          <Text color={c.muted} style={{ textAlign: 'center', paddingVertical: space.xl }}>
            {t('people.list.noMatches')}
          </Text>
        ) : null}

        {rows.length ? (
          <Capped items={rows as (StudentRow | GroupRow)[]} limit={25}>
            {(shown) => (
              <Card padded={false} style={{ padding: space.xs }}>
                {tab === 'students'
                  ? (shown as readonly StudentRow[]).map((s, i) => (
                      <PersonRow
                        key={s.id}
                        index={i}
                        account={{ studentId: s.id }}
                        title={s.name}
                        avatar={<Avatar name={s.name} avatar={s.avatar} seed={s.id} color={s.color} />}
                        subtitle={[s.subject, s.archived ? t('people.archived') : s.last_date ? t('people.list.lastLesson', { day: f.relativeDay(s.last_date) }) : t('people.list.noLessons')]
                          .filter(Boolean)
                          .join(' · ')}
                        currency={currency}
                        selected={selected === s.id}
                        onPress={() => router.push({ pathname: '/students/[id]', params: { id: s.id } })}
                      />
                    ))
                  : (shown as readonly GroupRow[]).map((g, i) => (
                      <PersonRow
                        key={g.id}
                        index={i}
                        account={g.billing === 'group' ? { groupId: g.id } : undefined}
                        title={g.name}
                        avatar={<Avatar name={g.name} color={g.color} group />}
                        subtitle={[
                          t('people.list.members', { count: g.members }),
                          g.archived ? t('people.archived') : g.last_date ? t('people.list.lastLesson', { day: f.relativeDay(g.last_date) }) : '',
                        ]
                          .filter(Boolean)
                          .join(' · ')}
                        currency={currency}
                        selected={selected === g.id}
                        onPress={() => router.push({ pathname: '/students/group/[id]', params: { id: g.id } })}
                      />
                    ))}
              </Card>
            )}
          </Capped>
        ) : null}

        {archivedCount && !q ? (
          <Pressable
            accessibilityRole="switch"
            accessibilityState={{ checked: archived }}
            onPress={() => setArchived(!archived)}
            style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm, minHeight: 44, paddingHorizontal: space.sm }}
          >
            <Icon name={archived ? 'eye' : 'eye-off'} size={18} color={c.muted} />
            <Text variant="label" color={c.muted}>
              {archived ? t('people.list.hideArchived') : t('people.list.showArchived', { count: archivedCount })}
            </Text>
          </Pressable>
        ) : null}
      </ScrollView>
    </View>
  );
}

/** A list row; the balance hook runs per row so every row stays live. */
function PersonRow({
  account,
  currency,
  avatar,
  title,
  subtitle,
  selected,
  onPress,
  index,
}: {
  index: number;
  account?: { studentId: string } | { groupId: string };
  currency: string;
  avatar: React.ReactNode;
  title: string;
  subtitle: string;
  selected: boolean;
  onPress: () => void;
}) {
  const t = useT();
  const f = useFormat();
  const { c } = useTheme();
  const balance = useAccountBalance(account ?? { groupId: '' });
  const owed = account && balance && balance.balanceCents > 0 ? balance.balanceCents : 0;
  return (
    <ListRow
      title={title}
      subtitle={subtitle}
      leading={avatar}
      selected={selected}
      onPress={onPress}
      index={index}
      trailing={
        owed ? (
          <Text variant="label" tabular color={c.warning}>
            {t('people.balance.owed', { amount: f.money(owed, currency) })}
          </Text>
        ) : undefined
      }
    />
  );
}
