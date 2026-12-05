import { type CSSProperties, useEffect, useRef, useState } from 'react';

import { Character } from '@/features/avatar/Character';
import { resolveAvatar } from '@/features/avatar/spec';

import styles from './Avatar.module.css';
import { Icon } from './Icon';
import { type FaceMember, figureBase, figureBox, phase, rowAt, showsBadge } from './groupFaces';
import { identity } from './identity';

export type { FaceMember };

export interface AvatarProps {
  name: string;
  /** Character JSON; null/undefined ⇒ the deterministic character for `seed ?? name`. */
  avatar?: string | null;
  seed?: string;
  /** Identity colour index (group badge). */
  color?: number;
  size?: number;
  group?: boolean;
  /** With `group`: the members to show as a face cluster (none ⇒ the generic group badge). */
  members?: readonly FaceMember[];
}

/** Person: SVG character cropped to a circle. Group: its members' figures in a row on the identity colour, else an icon badge. */
export function Avatar({ name, avatar, seed, color = 0, size = 36, group, members }: AvatarProps) {
  const cluster = group && members?.length;
  const style: CSSProperties = { width: size, height: size, borderRadius: group && !cluster ? size * 0.3 : undefined, ...identity(color) };
  const label = name ? { role: 'img', 'aria-label': name } : { 'aria-hidden': true };
  if (cluster) return <GroupFaces label={label} members={members} seed={seed ?? name} size={size} style={style} />;
  return (
    <span {...label} className={[styles.avatar, !group && styles.person].filter(Boolean).join(' ')} style={style}>
      {group ? <Icon name="users" size={size * 0.45} /> : <Character spec={resolveAvatar(avatar, seed ?? name)} size={size} />}
    </span>
  );
}

function GroupFaces({ label, members, seed, size, style }: { label: object; members: readonly FaceMember[]; seed: string; size: number; style: CSSProperties }) {
  const ref = useRef<HTMLSpanElement>(null);
  const [step, setStep] = useState(0);
  const { items, count, hidden, cycling } = rowAt(members, size, step);
  const { period, delay } = phase(seed);

  // One timer while visible on a visible page; reduced motion keeps the first figures still.
  useEffect(() => {
    const el = ref.current;
    if (!cycling || !el || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    let seen = false;
    let first: ReturnType<typeof setTimeout> | undefined;
    let every: ReturnType<typeof setInterval> | undefined;
    const tick = () => setStep((s) => s + 1);
    const stop = () => {
      clearTimeout(first);
      clearInterval(every);
    };
    const go = () => {
      stop();
      if (!seen || document.hidden) return;
      first = setTimeout(() => {
        tick();
        every = setInterval(tick, period);
      }, delay);
    };
    const io = new IntersectionObserver(([e]) => {
      seen = e.isIntersecting;
      go();
    });
    io.observe(el);
    document.addEventListener('visibilitychange', go);
    return () => {
      stop();
      io.disconnect();
      document.removeEventListener('visibilitychange', go);
    };
  }, [cycling, period, delay]);

  const base = Math.round(figureBase(count, size));
  const badge = count === 1 ? <Icon name="users" size={size * 0.22} /> : hidden && showsBadge(size) ? `+${hidden}` : null;
  const place = (slot: number) => {
    const { left, top, scale, z } = figureBox(count, slot, size);
    return { transform: `translate(${left}px, ${top}px) scale(${scale})`, zIndex: z };
  };
  return (
    <span {...label} ref={ref} className={styles.cluster} style={{ ...style, '--ring': `${size >= 48 ? 2 : 1.5}px` } as CSSProperties}>
      <span className={styles.stage} style={{ borderRadius: size * 0.3 }} aria-hidden>
        {items.map(({ key, slot, member }) => (
          <span
            key={key}
            className={[styles.figure, slot < 0 && styles.gone, slot === count - 1 && step > 0 && styles.enter].filter(Boolean).join(' ')}
            style={{ width: base, height: base, ...place(slot), '--from': place(count).transform } as CSSProperties}>
            <Character spec={resolveAvatar(member.avatar, member.seed)} size={base} bare />
          </span>
        ))}
      </span>
      {badge ? (
        <span className={styles.badge} style={{ minWidth: size * 0.36, height: size * 0.36, fontSize: Math.max(9, size * 0.17) }} aria-hidden>
          {badge}
        </span>
      ) : null}
    </span>
  );
}
