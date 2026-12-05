import { useId, useState } from 'react';

import { useT } from '@/i18n';
import { compareNames } from '@/i18n/search';
import { OwnerAvatar } from '@/features/people/OwnerAvatar';
import { Button, Icon, ListRow, Picker, type SelectOption, type SelectSection, Text } from '@/ui/kit';

import type { Owner } from './data';
import styles from './OwnerPicker.module.css';

const QUICK = 5;

// Decorative: the name is right next to it.
const avatarOf = (o: Owner) => (
  <span className={styles.deco} aria-hidden>
    <OwnerAvatar name={o.name} avatar={o.avatar} seed={o.id} color={o.color} size={36} group={o.kind === 'group'} />
  </span>
);

/**
 * Student/group chooser: the few most recent people as rows (never a wall: the rest is behind search), plus new.
 * Once chosen it collapses to one tappable line (unless `locked`).
 */
export function OwnerPicker({
  owners,
  value,
  onChange,
  onNew,
  locked,
}: {
  owners: Owner[];
  value: Owner | null;
  onChange: (o: Owner | null) => void;
  onNew?: () => void;
  locked?: boolean;
}) {
  const t = useT();
  const [open, setOpen] = useState(false);
  const hint = useId();

  if (value) {
    const body = (
      <>
        {avatarOf(value)}
        <span className={styles.text}>
          <Text variant="bodyStrong" lines={1}>
            {value.name}
          </Text>
          {value.subject ? (
            <Text variant="small" tone="muted" lines={1}>
              {value.subject}
            </Text>
          ) : null}
        </span>
      </>
    );
    return locked ? (
      <div className={styles.chosen}>{body}</div>
    ) : (
      <>
        <button type="button" className={styles.chosen} aria-describedby={hint} onClick={() => onChange(null)}>
          {body}
          <span className={styles.chev}>
            <Icon name="chevron-down" size={20} />
          </span>
        </button>
        <span id={hint} className="sr-only">
          {t('capture.owner.change')}
        </span>
      </>
    );
  }

  const active = owners.filter((o) => !o.archived);
  const quick = active.slice(0, QUICK);
  const toOption = (o: Owner): SelectOption => ({
    value: o.id,
    label: o.name,
    subtitle: o.kind === 'group' ? [t('capture.owner.group'), o.subject].filter(Boolean).join(' · ') : o.subject || undefined,
    leading: avatarOf(o),
  });
  const sections: SelectSection[] = [
    { title: t('capture.owner.recent'), options: quick.filter((o) => o.last).map(toOption) },
    { title: t('capture.owner.all'), options: [...active].sort((a, b) => compareNames(a.name, b.name)).map(toOption) },
  ];

  if (!active.length && onNew) return <Button kind="primary" icon="user-plus" label={t('capture.owner.newStudent')} onClick={onNew} className={styles.new} />;

  return (
    <div className={styles.wrap}>
      <div className={styles.rows}>
        {quick.map((o) => {
          const opt = toOption(o);
          return <ListRow key={o.id} title={opt.label} subtitle={opt.subtitle} leading={opt.leading} onClick={() => onChange(o)} />;
        })}
      </div>
      <div className={styles.actions}>
        {active.length > QUICK ? <Button kind="ghost" icon="search" label={t('capture.owner.search')} onClick={() => setOpen(true)} /> : null}
        {onNew ? <Button kind="ghost" icon="user-plus" label={t('capture.owner.newStudent')} onClick={onNew} /> : null}
      </div>
      <Picker open={open} onClose={() => setOpen(false)} title={t('capture.owner.title')} sections={sections} selected={[]} onSelect={(id) => onChange(active.find((o) => o.id === id)!)} />
    </div>
  );
}
