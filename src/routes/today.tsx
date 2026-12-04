import { SettingsLink } from '@/shell/SettingsLink';
import { useT } from '@/i18n';
import { Screen } from '@/ui/kit';

/** Today: agenda, up next, week summary. Keep <SettingsLink/> in the header actions (phone-only gear). */
export function Today() {
  const t = useT();
  return (
    <Screen title={t('common.tabs.today')} section="today" actions={<SettingsLink />}>
      <p>Today</p>
    </Screen>
  );
}
