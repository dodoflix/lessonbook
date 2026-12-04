import { useParams } from 'react-router';

import { GroupDetail as Body } from '@/features/people/GroupDetail';

export function GroupDetail() {
  const { id = '' } = useParams();
  return <Body key={id} id={id} />;
}
