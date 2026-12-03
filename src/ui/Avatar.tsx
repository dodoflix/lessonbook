import { View } from 'react-native';

import { Character } from '@/features/avatar/Character';
import { resolveAvatar } from '@/features/avatar/spec';

import { Icon } from './kit';
import { useTheme } from './theme';

export interface AvatarProps {
  name: string;
  /** Character JSON; null/undefined ⇒ the deterministic character for `seed ?? name`. */
  avatar?: string | null;
  seed?: string;
  /** Identity color index (group badge). */
  color?: number;
  size?: number;
  group?: boolean;
}

/** Person: SVG character cropped to a circle. Group: icon badge on the identity color. */
export function Avatar({ name, avatar, seed, color = 0, size = 36, group }: AvatarProps) {
  const { palette } = useTheme();
  const p = palette[color % palette.length];
  return (
    <View
      accessibilityLabel={name}
      style={{ width: size, height: size, borderRadius: group ? size * 0.3 : size / 2, overflow: 'hidden', backgroundColor: p.bg, alignItems: 'center', justifyContent: 'center' }}>
      {group ? <Icon name="users" size={size * 0.45} color={p.fg} /> : <Character spec={resolveAvatar(avatar, seed ?? name)} size={size} />}
    </View>
  );
}
