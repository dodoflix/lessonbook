import { useState } from 'react';
import { Pressable, View } from 'react-native';

import { useT } from '@/i18n';
import { compareNames } from '@/i18n/search';
import { Avatar, Button, Icon, ListRow, Picker, type SelectSection, Text } from '@/ui/kit';
import { radius, space, useTheme } from '@/ui/theme';

import type { Owner } from './data';

const QUICK = 5;
const ROW = 56; // the chosen-owner line and the new-student button

/**
 * Student/group chooser: the few most recent people as rows (never a wall: the rest is behind search), plus new.
 * Once chosen it collapses to one tappable line (unless `locked`).
 */
function ownerOption(o: Owner, groupLabel: string) {
  return {
    value: o.id,
    label: o.name,
    subtitle: o.kind === 'group' ? [groupLabel, o.subject].filter(Boolean).join(' · ') : o.subject || undefined,
    leading: <Avatar name={o.name} avatar={o.avatar} seed={o.id} color={o.color} size={36} group={o.kind === 'group'} />,
  };
}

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
  const { c } = useTheme();
  const [open, setOpen] = useState(false);

  if (value) {
    return (
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={locked ? value.name : t('capture.owner.change')}
        disabled={locked}
        onPress={() => onChange(null)}
        style={{ flexDirection: 'row', alignItems: 'center', gap: space.md, minHeight: ROW, paddingHorizontal: space.md, borderRadius: radius.md, backgroundColor: c.surfaceAlt }}>
        <Avatar name={value.name} avatar={value.avatar} seed={value.id} color={value.color} size={36} group={value.kind === 'group'} />
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text variant="bodyStrong" numberOfLines={1}>
            {value.name}
          </Text>
          {value.subject ? (
            <Text variant="small" color={c.muted} numberOfLines={1}>
              {value.subject}
            </Text>
          ) : null}
        </View>
        {locked ? null : <Icon name="chevron-down" size={20} color={c.muted} />}
      </Pressable>
    );
  }

  const active = owners.filter((o) => !o.archived);
  const quick = active.slice(0, QUICK);
  const toOption = (o: Owner) => ownerOption(o, t('capture.owner.group'));
  const sections: SelectSection[] = [
    { title: t('capture.owner.recent'), options: quick.filter((o) => o.last).map(toOption) },
    { title: t('capture.owner.all'), options: [...active].sort((a, b) => compareNames(a.name, b.name)).map(toOption) },
  ];

  if (!active.length && onNew) return <Button kind="primary" icon="user-plus" label={t('capture.owner.newStudent')} onPress={onNew} style={{ minHeight: ROW }} />;

  return (
    <View style={{ gap: space.xs }}>
      {/* Negative margins: the rows' own padding must not indent them from the sheet's content edge. */}
      <View style={{ marginHorizontal: -space.md }}>
        {quick.map((o) => {
          const opt = toOption(o);
          return <ListRow key={o.id} title={opt.label} subtitle={opt.subtitle} leading={opt.leading} onPress={() => onChange(o)} />;
        })}
      </View>
      <View style={{ flexDirection: 'row', gap: space.xs, marginLeft: -space.lg }}>
        {active.length > QUICK ? <Button kind="ghost" icon="search" label={t('capture.owner.search')} onPress={() => setOpen(true)} /> : null}
        {onNew ? <Button kind="ghost" icon="user-plus" label={t('capture.owner.newStudent')} onPress={onNew} /> : null}
      </View>
      <Picker open={open} onClose={() => setOpen(false)} title={t('capture.owner.title')} sections={sections} selected={[]} onSelect={(id) => onChange(active.find((o) => o.id === id)!)} />
    </View>
  );
}
