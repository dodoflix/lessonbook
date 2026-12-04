import { useSearchParams } from 'react-router';

import { NewSession } from '@/features/calendar/NewSession';
import { SessionDetail } from '@/features/calendar/SessionDetail';
import { dateParam } from '@/features/capture/schedule';
import { useOwners } from '@/features/capture/data';

/**
 * Session sheet. `?new=1&date=&time=` (+ `studentId`/`groupId`) schedules a one-off or weekly series;
 * `?key=<occurrence key>&date=` shows one session (`mode=cancel` opens the cancel choices directly).
 */
export function Session() {
  const [p] = useSearchParams();
  const owners = useOwners();
  if (!owners) return null;
  if (p.get('new')) return <NewSession date={dateParam(p.get('date') ?? undefined)} time={p.get('time') ?? undefined} ownerId={p.get('studentId') ?? p.get('groupId') ?? undefined} owners={owners} />;
  return <SessionDetail occKey={p.get('key') ?? ''} date={p.get('date') ?? undefined} mode={p.get('mode') === 'cancel' ? 'cancel' : 'view'} />;
}
