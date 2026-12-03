import { useState } from 'react';
import { Pressable, View } from 'react-native';

import { useT } from '@/i18n';
import { Avatar, Button, Chip, ChipRow, Picker, type SelectSection, Text, type PressState } from '@/ui/kit';
import { radius, space, useTheme } from '@/ui/theme';

import type { Owner } from './data';

const QUICK = 5;

function OwnerChip({ owner, onPress }: { owner: Owner; onPress: () => void }) {
  const { c } = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={owner.name}
      onPress={onPress}
      style={(s) => {
        const { pressed, hovered } = s as PressState;
        return [
          { flexDirection: 'row', alignItems: 'center', gap: space.sm, minHeight: 44, paddingLeft: space.sm, paddingRight: space.md, borderRadius: radius.pill, backgroundColor: c.surfaceAlt, borderWidth: 1.5, borderColor: hovered ? c.borderStrong : 'transparent' },
          pressed && { opacity: 0.75 },
        ];
      }}>
      <Avatar name={owner.name} avatar={owner.avatar} seed={owner.id} color={owner.color} size={28} group={owner.kind === 'group'} />
      <Text variant="label" numberOfLines={1} style={{ maxWidth: 160 }}>
        {owner.name}
      </Text>
    </Pressable>
  );
}

/**
 * Student/group chooser: a row of recent people, a searchable picker for the rest.
 * Once chosen it collapses to one line with a Change action (unless `locked`).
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
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.md, minHeight: 56, paddingHorizontal: space.md, borderRadius: radius.md, backgroundColor: c.surfaceAlt }}>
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
        {locked ? null : <Button kind="ghost" label={t('capture.owner.change')} onPress={() => onChange(null)} />}
      </View>
    );
  }

  const active = owners.filter((o) => !o.archived);
  const quick = active.slice(0, QUICK);
  const toOption = (o: Owner) => ownerOption(o, t('capture.owner.group'));
  const sections: SelectSection[] = [
    { title: t('capture.owner.recent'), options: quick.filter((o) => o.last).map(toOption) },
    { title: t('capture.owner.all'), options: [...active].sort((a, b) => a.name.localeCompare(b.name)).map(toOption) },
  ];

  return (
    <View style={{ gap: space.md }}>
      <ChipRow>
        {quick.map((o) => (
          <OwnerChip key={o.id} owner={o} onPress={() => onChange(o)} />
        ))}
      </ChipRow>
      <View style={{ flexDirection: 'row', gap: space.sm }}>
        {active.length > QUICK ? <Chip label={t('capture.owner.search')} icon="search" onPress={() => setOpen(true)} /> : null}
        {onNew ? <Chip label={t('capture.owner.newStudent')} icon="plus" onPress={onNew} /> : null}
      </View>
      <Picker open={open} onClose={() => setOpen(false)} title={t('capture.owner.title')} sections={sections} selected={[]} onSelect={(id) => onChange(active.find((o) => o.id === id)!)} />
    </View>
  );
}
