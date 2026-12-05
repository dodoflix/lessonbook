import { useEffect, useState } from 'react';
import { useLocation, useOutlet } from 'react-router';

import { PeopleList, type Tab } from '@/features/people/PeopleList';
import styles from '@/features/people/PeopleList.module.css';
import { useT } from '@/i18n';
import { openModal } from '@/nav';
import { Button, EmptyState, useLayout } from '@/ui/kit';

/**
 * /students layout. Phone and narrow tablets: the list, or the detail alone (back button in its header).
 * Split (>= 1000px): list pane beside the selected detail; same URLs.
 */
export function Students() {
  const t = useT();
  const { split } = useLayout();
  const outlet = useOutlet();
  const { pathname } = useLocation();
  const onGroup = pathname.startsWith('/students/group/');
  const [tab, setTab] = useState<Tab>(onGroup ? 'groups' : 'students');
  const [search, setSearch] = useState('');
  const [archived, setArchived] = useState(false);
  // Deep links and in-list navigation keep the tab in step with what is open.
  const open = pathname === '/students' ? null : onGroup ? 'groups' : 'students';
  useEffect(() => {
    if (open) setTab(open);
  }, [open]);
  const state = { tab, setTab, search, setSearch, archived, setArchived };

  if (!split) return outlet ?? <PeopleList state={state} />;
  return (
    <div className={styles.split}>
      <aside className={styles.pane} aria-label={t('common.tabs.students')}>
        <PeopleList state={state} pane heading={outlet ? 'h2' : 'h1'} />
      </aside>
      <div className={styles.detail}>
        {outlet ?? (
          <main className={styles.empty}>
            <EmptyState
              icon="users"
              tint="students"
              title={t(tab === 'groups' ? 'people.pick.groupTitle' : 'people.pick.title')}
              action={<Button kind="primary" icon="plus" label={t(tab === 'groups' ? 'people.list.addGroup' : 'people.list.addStudent')} onClick={() => openModal(tab === 'groups' ? '/group-form' : '/student-form')} />}
            />
          </main>
        )}
      </div>
    </div>
  );
}
