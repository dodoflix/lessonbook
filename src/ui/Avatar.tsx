import type { CSSProperties } from 'react';

import { Character } from '@/features/avatar/Character';
import { resolveAvatar } from '@/features/avatar/spec';

import styles from './Avatar.module.css';
import { Icon } from './Icon';
import { identity } from './identity';

export interface AvatarProps {
  name: string;
  /** Character JSON; null/undefined ⇒ the deterministic character for `seed ?? name`. */
  avatar?: string | null;
  seed?: string;
  /** Identity colour index (group badge). */
  color?: number;
  size?: number;
  group?: boolean;
}

/** Person: SVG character cropped to a circle. Group: icon badge on the identity colour. */
export function Avatar({ name, avatar, seed, color = 0, size = 36, group }: AvatarProps) {
  const style: CSSProperties = { width: size, height: size, borderRadius: group ? size * 0.3 : undefined, ...identity(color) };
  return (
    <span {...(name ? { role: 'img', 'aria-label': name } : { 'aria-hidden': true })} className={[styles.avatar, !group && styles.person].filter(Boolean).join(' ')} style={style}>
      {group ? <Icon name="users" size={size * 0.45} /> : <Character spec={resolveAvatar(avatar, seed ?? name)} size={size} />}
    </span>
  );
}
