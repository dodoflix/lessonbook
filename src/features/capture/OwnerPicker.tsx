import { useState } from 'react';

import { useT } from '@/i18n';
import { compareNames } from '@/i18n/search';
import { OwnerAvatar } from '@/features/people/OwnerAvatar';
import { Button, Card, Icon, ListRow, Picker, type SelectOption, type SelectSection, Row, Stack } from '@/ui/kit';

import type { Owner } from './data';

const QUICK = 5;

// Decorative: the name is right next to it (an unnamed avatar is hidden from assistive tech).
const avatarOf = (o: Owner) => <OwnerAvatar name="" avatar={o.avatar} seed={o.id} color={o.color} size={36} group={o.kind === 'group'} />;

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

  if (value) {
    return (
      <Card tone="alt" pad="none" radius="md">
        <ListRow
          title={value.name}
          subtitle={value.subject || undefined}
          leading={avatarOf(value)}
          trailing={locked ? undefined : <Icon name="chevron-down" size={20} tone="muted" />}
          onClick={locked ? undefined : () => onChange(null)}
          hint={locked ? undefined : t('capture.owner.change')}
        />
      </Card>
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

  if (!active.length && onNew) return <Button kind="primary" size="lg" icon="user-plus" label={t('capture.owner.newStudent')} onClick={onNew} block />;

  return (
    <Stack gap="xs">
      {quick.length ? (
        <Card tone="alt" pad="none" radius="md">
          {quick.map((o) => {
            const opt = toOption(o);
            return <ListRow key={o.id} title={opt.label} subtitle={opt.subtitle} leading={opt.leading} onClick={() => onChange(o)} />;
          })}
        </Card>
      ) : null}
      <Row wrap gap="xs">
        {active.length > QUICK ? <Button kind="ghost" icon="search" label={t('capture.owner.search')} onClick={() => setOpen(true)} /> : null}
        {onNew ? <Button kind="ghost" icon="user-plus" label={t('capture.owner.newStudent')} onClick={onNew} /> : null}
      </Row>
      <Picker open={open} onClose={() => setOpen(false)} title={t('capture.owner.title')} sections={sections} selected={[]} onSelect={(id) => onChange(active.find((o) => o.id === id)!)} />
    </Stack>
  );
}
