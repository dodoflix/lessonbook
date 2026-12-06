import { useT } from '@/i18n';
import { Card, CUE_NAMES, IconButton, ListRow, play, Section, Segmented, setSound, Stack, Text, Toggle, useSound, type Volume } from '@/ui/kit';

/** Settings → Sound: on/off and volume (device-local), and every cue with its own play button so you can judge each one. */
export function SoundSection() {
  const t = useT();
  const { enabled, volume } = useSound();
  const volumes: { value: Volume; label: string }[] = [
    { value: 'low', label: t('settings.sound.low') },
    { value: 'medium', label: t('settings.sound.medium') },
  ];
  return (
    <Section title={t('settings.sound.title')} icon="music">
      <Card>
        <Stack gap="lg">
          <Toggle label={t('settings.sound.toggle')} value={enabled} onChange={(on) => setSound({ enabled: on })} />
          {enabled ? (
            <>
              <Segmented<Volume>
                aria-label={t('settings.sound.volume')}
                value={volume}
                options={volumes}
                onChange={(v) => {
                  setSound({ volume: v });
                  play('lesson', { preview: true });
                }}
              />
              <Stack gap="xs">
                {CUE_NAMES.map((cue) => {
                  const name = t(`settings.sound.cues.${cue}.title`);
                  return (
                    <ListRow
                      key={cue}
                      title={name}
                      subtitle={t(`settings.sound.cues.${cue}.hint`)}
                      trailing={<IconButton icon="play-circle" tone="accent" label={t('settings.sound.play', { name })} onClick={() => play(cue, { preview: true })} />}
                    />
                  );
                })}
              </Stack>
            </>
          ) : null}
          <Text variant="small" tone="muted" as="p">
            {t('settings.sound.hint')}
          </Text>
        </Stack>
      </Card>
    </Section>
  );
}
