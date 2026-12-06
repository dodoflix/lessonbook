import { useT } from '@/i18n';

import { indicatorOf } from './reconnect';
import { useSyncState } from './status';

/** For the phone header: the state to mark and the sentence that names it, or null in normal states. */
export function useSyncIndicator(): { status: 'warning'; text: string } | null {
  const t = useT();
  const kind = indicatorOf(useSyncState());
  return kind ? { status: 'warning', text: t(`settings.sync.indicator.${kind}`) } : null;
}
