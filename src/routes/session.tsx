import { useSearchParams } from 'react-router';

import { SessionDetail } from '@/features/calendar/SessionDetail';

/**
 * Session sheet: `?key=<occurrence key>&date=` shows one session (`mode=cancel` opens the cancel choices directly).
 * New sessions are planned from the log sheet (`/log`).
 */
export function Session() {
  const [p] = useSearchParams();
  return <SessionDetail occKey={p.get('key') ?? ''} date={p.get('date') ?? undefined} mode={p.get('mode') === 'cancel' ? 'cancel' : 'view'} />;
}
