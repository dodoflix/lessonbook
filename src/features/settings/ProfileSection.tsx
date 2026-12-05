import { useState } from 'react';

import { setSetting, useSettings } from '@/db/settings';
import { chooseLanguage, LANGUAGES, type Language, useLanguage, useT } from '@/i18n';
import { openModal } from '@/nav';
import { Card, EditableAvatar, Field, Fill, Row, Section, Segmented, Stack } from '@/ui/kit';

/** Settings → Profile: character, name (saved once, on blur) and the instant language switch. */
export function ProfileSection() {
  const t = useT();
  const language = useLanguage();
  const s = useSettings();
  const [draft, setDraft] = useState<string | null>(null);

  return (
    <Section title={t('settings.profile.title')} icon="user">
      <Card>
        <Stack gap="lg">
          <Row gap="md">
            <EditableAvatar label={t('avatar.edit')} name={s.teacherName} avatar={s.teacherAvatar} seed="teacher" onClick={() => openModal('/avatar?teacher=1')} />
            <Fill>
              <Field
                aria-label={t('settings.profile.name')}
                placeholder={t('settings.profile.name')}
                autoComplete="name"
                value={draft ?? s.teacherName}
                onChangeText={setDraft}
                onBlur={() => {
                  if (draft !== null && draft.trim() !== s.teacherName) void setSetting('teacherName', draft.trim());
                  setDraft(null);
                }}
              />
            </Fill>
          </Row>
          <Segmented<Language> aria-label={t('onboarding.welcome.language')} value={language} options={LANGUAGES.map((l) => ({ value: l.code, label: l.name }))} onChange={(code) => void chooseLanguage(code)} />
        </Stack>
      </Card>
    </Section>
  );
}
