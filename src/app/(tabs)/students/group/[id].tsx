import { useLocalSearchParams } from 'expo-router';

import { GroupDetail } from '@/features/people/GroupDetail';

export default function Page() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <GroupDetail key={id} id={id} />;
}
