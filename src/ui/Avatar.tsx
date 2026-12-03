import { View } from 'react-native';

import { Icon, Text } from './kit';
import { useTheme } from './theme';

/** Initials in the person's identity color. */
export function Avatar({ name, color = 0, size = 36, group }: { name: string; color?: number; size?: number; group?: boolean }) {
  const { palette } = useTheme();
  const p = palette[color % palette.length];
  const initials = name.trim().split(/\s+/).slice(0, 2).map((w) => w[0]?.toUpperCase() ?? '').join('') || '?';
  return (
    <View style={{ width: size, height: size, borderRadius: group ? size * 0.3 : size / 2, backgroundColor: p.bg, alignItems: 'center', justifyContent: 'center' }}>
      {group ? <Icon name="users" size={size * 0.45} color={p.fg} /> : <Text style={{ fontSize: size * 0.4, fontWeight: '600', color: p.fg }}>{initials}</Text>}
    </View>
  );
}
