import { router } from 'expo-router';
import { View } from 'react-native';

import { PeopleList } from '@/features/people/PeopleList';
import { useT } from '@/i18n';
import { Button, EmptyState } from '@/ui/kit';
import { useLayout } from '@/ui/theme';

/** Stacked: the list. Split: the list already sits in the layout, so show a gentle prompt. */
export default function Page() {
  const t = useT();
  const { split } = useLayout();
  if (!split) return <PeopleList />;
  return (
    <View style={{ flex: 1, justifyContent: 'center' }}>
    <EmptyState
      icon="users"
      tint="students"
      title={t('people.pick.title')}
      action={<Button kind="primary" icon="plus" label={t('people.list.addStudent')} onPress={() => router.push('/student-form')} />}
    />
    </View>
  );
}
