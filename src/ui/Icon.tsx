import { ICONS, type IconName } from './icons';

export type { IconName };

/** `label` makes the icon meaningful to screen readers; without it the icon is decorative (its button carries the label). */
export function Icon({ name, size = 20, color, label }: { name: IconName; size?: number; color?: string; label?: string }) {
  const Glyph = ICONS[name];
  return <Glyph size={size} color={color ?? 'currentColor'} strokeWidth={2} aria-hidden={label ? undefined : true} aria-label={label} role={label ? 'img' : undefined} focusable={false} />;
}
