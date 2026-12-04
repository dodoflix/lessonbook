import { useParams } from 'react-router';

import { StudentDetail as Body } from '@/features/people/StudentDetail';

export function StudentDetail() {
  const { id = '' } = useParams();
  return <Body key={id} id={id} />;
}
