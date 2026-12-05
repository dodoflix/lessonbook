import { useEffect, useRef } from 'react';
import { useLocation, useParams } from 'react-router';

import { useQuery } from '@/db/db';
import { isSampleId } from '@/db/sample';
import { useSettings } from '@/db/settings';
import type { Group, Student } from '@/db/schema';
import { useFormat } from '@/domain/format';
import { useAccountBalance } from '@/features/money/balance';
import { useT } from '@/i18n';
import { compareNames, matchesSearch } from '@/i18n/search';
import { openModal } from '@/nav';
import { SettingsLink } from '@/shell/SettingsLink';
import { OwnerAvatar } from './OwnerAvatar';
import { Avatar, Button, Capped, Card, EmptyState, HeaderGlow, Icon, IconButton, ListRow, Screen, Segmented, Text, useLayout } from '@/ui/kit';

import styles from './PeopleList.module.css';

type GroupRow = Group & { members: number };
export type Tab = 'students' | 'groups';
/** Lifted into the /students layout so search, tab and archive toggle survive opening a detail page and coming back. */
export interface ListState {
  tab: Tab;
  setTab: (t: Tab) => void;
  search: string;
  setSearch: (s: string) => void;
  archived: boolean;
  setArchived: (a: boolean) => void;
}

/** Students | Groups list: a page of its own on phones, the left pane beside the detail when `pane`. */
export function PeopleList({ state, pane, heading = 'h2' }: { state: ListState; pane?: boolean; heading?: 'h1' | 'h2' }) {
  const t = useT();
  const addLabel = state.tab === 'students' ? t('people.list.addStudent') : t('people.list.addGroup');
  const add = <IconButton icon="plus" label={addLabel} size={24} className={styles.add} onClick={() => openModal(state.tab === 'students' ? '/student-form' : '/group-form')} />;
  if (!pane)
    return (
      <Screen
        section="students"
        title={t('common.tabs.students')}
        actions={
          <>
            {add}
            <SettingsLink />
          </>
        }>
        <div className={`${styles.list} ${styles.page}`}>
          <Body state={state} />
        </div>
      </Screen>
    );
  return (
    <>
      <HeaderGlow />
      <div className={styles.list}>
        <div className={styles.top}>
          <Text as={heading} variant="title">
            {t('common.tabs.students')}
          </Text>
          {add}
        </div>
        <Body state={state} />
      </div>
    </>
  );
}

function Body({ state: { tab, setTab, search, setSearch, archived, setArchived } }: { state: ListState }) {
  const t = useT();
  const { wide } = useLayout();
  const { currency } = useSettings();
  const { pathname } = useLocation();
  const { id: selected } = useParams();
  const searchRef = useRef<HTMLInputElement>(null);

  const students = useQuery<Student>('SELECT * FROM students WHERE deleted = 0 ORDER BY name COLLATE NOCASE');
  const groups = useQuery<GroupRow>(
    `SELECT g.*,
       (SELECT COUNT(*) FROM group_members m JOIN students s ON s.id = m.student_id AND s.deleted = 0 WHERE m.group_id = g.id AND m.deleted = 0) AS members
     FROM groups g WHERE g.deleted = 0 ORDER BY g.name COLLATE NOCASE`,
  );

  // `/` focuses the search unless the user is typing somewhere.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement;
      if (e.key !== '/' || e.metaKey || e.ctrlKey || e.altKey || /INPUT|TEXTAREA|SELECT/.test(el.tagName) || el.isContentEditable || document.querySelector('dialog[open]')) return;
      e.preventDefault();
      searchRef.current?.focus();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const q = search.trim();
  const matches = <T extends { name: string; subject: string; archived: 0 | 1 }>(rows: T[] | undefined) =>
    (rows ?? []).filter((r) => matchesSearch(`${r.name} ${r.subject}`, q) && (archived || !r.archived || !!q)).sort((a, b) => compareNames(a.name, b.name));
  const shownStudents = tab === 'students' ? matches(students) : [];
  const shownGroups = tab === 'groups' ? matches(groups) : [];
  const count = tab === 'students' ? shownStudents.length : shownGroups.length;
  const all = tab === 'students' ? students : groups;
  const archivedCount = (all ?? []).filter((r) => r.archived).length;
  const addForm = tab === 'students' ? '/student-form' : '/group-form';
  const addLabel = tab === 'students' ? t('people.list.addStudent') : t('people.list.addGroup');
  const inGroup = pathname.startsWith('/students/group/');

  return (
    <>
      <Segmented
        value={tab}
        onChange={setTab}
        aria-label={t('common.tabs.students')}
        options={[
          { value: 'students', label: t('people.list.students') },
          { value: 'groups', label: t('people.list.groups') },
        ]}
      />
      <div className={styles.search}>
        <Icon name="search" size={18} />
        <input
          ref={searchRef}
          type="search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          onKeyDown={(e) => e.key === 'Escape' && search && (e.stopPropagation(), setSearch(''))}
          aria-label={t('common.actions.search')}
          placeholder={wide ? t('people.list.searchHint') : t('common.actions.search')}
        />
        {search ? <IconButton icon="x" label={t('people.list.clearSearch')} size={16} className={styles.clear} onClick={() => setSearch('')} /> : <span className={styles.clearHold} />}
      </div>

      {all?.length === 0 ? (
        <EmptyState icon={tab === 'students' ? 'user-plus' : 'users'} tint="students" title={tab === 'students' ? t('people.list.noStudents') : t('people.list.noGroups')} action={<Button kind="primary" icon="plus" label={addLabel} onClick={() => openModal(addForm)} />} />
      ) : all && count === 0 ? (
        <Text tone="muted" center className={styles.none}>
          {t('people.list.noMatches')}
        </Text>
      ) : null}

      {count ? (
        <Capped items={(tab === 'students' ? shownStudents : shownGroups) as (Student | GroupRow)[]} limit={25}>
          {(shown) => (
            <Card padded={false} className={styles.rows}>
              {tab === 'students'
                ? (shown as readonly Student[]).map((s, i) => (
                    <PersonRow
                      key={s.id}
                      index={i}
                      account={{ studentId: s.id }}
                      title={s.name}
                      avatar={<Avatar name="" avatar={s.avatar} seed={s.id} color={s.color} />}
                      subtitle={[s.subject, isSampleId(s.id) ? t('people.sample') : '', s.archived ? t('people.archived') : ''].filter(Boolean).join(' · ')}
                      currency={currency}
                      selected={!inGroup && selected === s.id}
                      to={`/students/${s.id}`}
                    />
                  ))
                : (shown as readonly GroupRow[]).map((g, i) => (
                    <PersonRow
                      key={g.id}
                      index={i}
                      account={g.billing === 'group' ? { groupId: g.id } : undefined}
                      title={g.name}
                      avatar={<OwnerAvatar name="" seed={g.id} color={g.color} group />}
                      subtitle={[t('people.list.members', { count: g.members }), isSampleId(g.id) ? t('people.sample') : '', g.archived ? t('people.archived') : ''].filter(Boolean).join(' · ')}
                      currency={currency}
                      selected={inGroup && selected === g.id}
                      to={`/students/group/${g.id}`}
                    />
                  ))}
            </Card>
          )}
        </Capped>
      ) : null}

      {archivedCount && !q ? (
        <Button
          kind="ghost"
          className={styles.archive}
          icon={archived ? 'eye' : 'eye-off'}
          aria-pressed={archived}
          label={archived ? t('people.list.hideArchived') : t('people.list.showArchived', { count: archivedCount })}
          onClick={() => setArchived(!archived)}
        />
      ) : null}
    </>
  );
}

/** A list row; the balance hook runs per row so every row stays live (undefined, hence no badge, in payday mode). */
function PersonRow({
  account,
  currency,
  avatar,
  title,
  subtitle,
  selected,
  to,
  index,
}: {
  index: number;
  account?: { studentId: string } | { groupId: string };
  currency: string;
  avatar: React.ReactNode;
  title: string;
  subtitle: string;
  selected: boolean;
  to: string;
}) {
  const t = useT();
  const f = useFormat();
  const balance = useAccountBalance(account ?? { groupId: '' });
  const owed = account && balance && balance.balanceCents > 0 ? balance.balanceCents : 0;
  return (
    <ListRow
      title={title}
      subtitle={[subtitle, owed ? t('people.balance.owed', { amount: f.money(owed, currency) }) : ''].filter(Boolean).join(' · ')}
      leading={avatar}
      selected={selected}
      to={to}
      index={index}
      trailing={owed ? <Icon name="alert-circle" size={18} color="var(--warning)" /> : undefined}
    />
  );
}
