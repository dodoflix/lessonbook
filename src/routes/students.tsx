import { useEffect, useState } from 'react';
import { useLocation, useOutlet } from 'react-router';

import { PeopleList, type Tab } from '@/features/people/PeopleList';
import { useT } from '@/i18n';
import { openModal } from '@/nav';
import { Button, Center, EmptyState, Split, useLayout } from '@/ui/kit';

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
    <Split glow master={<PeopleList state={state} pane heading={outlet ? 'h2' : 'h1'} />} masterLabel={t('common.tabs.students')}>
      {outlet ?? (
        <Center as="main" fill>
          <EmptyState
            icon="users"
            tint="students"
            title={t(tab === 'groups' ? 'people.pick.groupTitle' : 'people.pick.title')}
            action={<Button kind="primary" icon="plus" label={t(tab === 'groups' ? 'people.list.addGroup' : 'people.list.addStudent')} onClick={() => openModal(tab === 'groups' ? '/group-form' : '/student-form')} />}
          />
        </Center>
      )}
    </Split>
  );
}
