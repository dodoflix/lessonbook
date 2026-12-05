import { useState } from 'react';

import { setSetting, useSettings } from '@/db/settings';
import { chooseLanguage, LANGUAGES, type Language, useLanguage, useT } from '@/i18n';
import { openModal } from '@/nav';
import { Avatar, Card, Field, Icon, Section, Segmented } from '@/ui/kit';

import styles from './Settings.module.css';

/** Settings → Profile: character, name (saved once, on blur) and the instant language switch. */
export function ProfileSection() {
  const t = useT();
  const language = useLanguage();
  const s = useSettings();
  const [draft, setDraft] = useState<string | null>(null);

  return (
    <Section title={t('settings.profile.title')} icon="user">
      <Card className={styles.stack}>
        <div className={styles.who}>
          <button type="button" className={styles.avatar} aria-label={t('avatar.edit')} onClick={() => openModal('/avatar?teacher=1')}>
            <Avatar name={s.teacherName} avatar={s.teacherAvatar} seed="teacher" size={56} />
            <span className={styles.edit} aria-hidden>
              <Icon name="edit-2" size={12} />
            </span>
          </button>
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
        </div>
        <Segmented<Language> aria-label={t('onboarding.welcome.language')} value={language} options={LANGUAGES.map((l) => ({ value: l.code, label: l.name }))} onChange={(code) => void chooseLanguage(code)} />
      </Card>
    </Section>
  );
}
