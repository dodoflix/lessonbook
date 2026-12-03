import { useState } from 'react';
import { Pressable, View } from 'react-native';

import { useT } from '@/i18n';
import { Avatar, Button, Chip, Field, Text, type PressState } from '@/ui/kit';
import { radius, space, useTheme } from '@/ui/theme';

import type { Owner } from './data';

const SHOWN = 8;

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
 * Student/group chooser: recent people as chips, search to reach the rest.
 * Once chosen it collapses to one line with a Change action (unless `locked`).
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
  const { c } = useTheme();
  const [q, setQ] = useState('');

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

  const needle = q.trim().toLowerCase();
  const active = owners.filter((o) => !o.archived);
  const matches = needle ? active.filter((o) => `${o.name} ${o.subject}`.toLowerCase().includes(needle)) : active.slice(0, SHOWN);
  const hidden = needle ? 0 : active.length - matches.length;

  return (
    <View style={{ gap: space.md }}>
      {active.length > SHOWN ? (
        <Field
          value={q}
          onChangeText={setQ}
          placeholder={t('capture.owner.search')}
          accessibilityLabel={t('capture.owner.search')}
          autoCorrect={false}
          returnKeyType="search"
          onSubmitEditing={() => matches.length === 1 && onChange(matches[0])}
        />
      ) : null}
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.sm }}>
        {matches.map((o) => (
          <OwnerChip key={o.id} owner={o} onPress={() => onChange(o)} />
        ))}
        {onNew ? <Chip label={t('capture.owner.newStudent')} icon="plus" onPress={onNew} /> : null}
      </View>
      {hidden > 0 ? (
        <Text variant="small" color={c.muted}>
          {t('capture.owner.more', { count: hidden })}
        </Text>
      ) : needle && !matches.length ? (
        <Text variant="small" color={c.muted}>
          {t('capture.owner.noMatch')}
        </Text>
      ) : null}
    </View>
  );
}
