import { finishOnboarding } from '@/features/onboarding/state';
import { useT } from '@/i18n';
import { navigate } from '@/nav';
import { Button, Screen } from '@/ui/kit';

/** First-launch flow (welcome + language, teacher profile, sync choice). Placeholder: just lets you in. */
export function Onboarding() {
  const t = useT();
  return (
    <Screen title={t('common.appName')}>
      <Button
        kind="primary"
        size="lg"
        label={t('common.actions.done')}
        onClick={() => void finishOnboarding().then(() => navigate('/', { replace: true }))}
      />
    </Screen>
  );
}
