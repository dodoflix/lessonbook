import { useLocalSearchParams } from 'expo-router';

import { dateParam } from '@/features/capture/schedule';
import { NewSession } from '@/features/calendar/NewSession';
import { SessionDetail } from '@/features/calendar/SessionDetail';
import { useOwners } from '@/features/capture/data';

/**
 * Session sheet. `?new=1&date=&time=` (+ `studentId`/`groupId`) schedules a one-off or weekly series;
 * `?key=<occurrence key>&date=` shows one session (`mode=cancel` opens the cancel choices directly).
 */
export default function Session() {
  const p = useLocalSearchParams<{ key?: string; date?: string; time?: string; new?: string; mode?: string; studentId?: string; groupId?: string }>();
  const owners = useOwners();
  if (!owners) return null;
  if (p.new) return <NewSession date={dateParam(p.date)} time={p.time} ownerId={p.studentId ?? p.groupId} owners={owners} />;
  return <SessionDetail occKey={p.key ?? ''} date={p.date} mode={p.mode === 'cancel' ? 'cancel' : 'view'} />;
}
