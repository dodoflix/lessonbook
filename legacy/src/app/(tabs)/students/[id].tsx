import { useLocalSearchParams } from 'expo-router';

import { StudentDetail } from '@/features/people/StudentDetail';

export default function Page() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <StudentDetail key={id} id={id} />;
}
