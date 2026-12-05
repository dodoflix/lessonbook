import { ICONS, type IconName } from './icons';

export type { IconName };

const TONE = { muted: 'var(--muted)', faint: 'var(--faint)', accent: 'var(--accent)', danger: 'var(--danger)', success: 'var(--success)', warning: 'var(--warning)' } as const;

/** `tone` is a semantic colour (default: the surrounding text colour). `label` makes the icon meaningful to screen readers; without it the icon is decorative (its button carries the label). */
export function Icon({ name, size = 20, tone, label }: { name: IconName; size?: number; tone?: keyof typeof TONE; label?: string }) {
  const Glyph = ICONS[name];
  return <Glyph size={size} color={tone ? TONE[tone] : 'currentColor'} strokeWidth={2} aria-hidden={label ? undefined : true} aria-label={label} role={label ? 'img' : undefined} focusable={false} />;
}
