/**
 * Celebrations: a friendly toast with a small sparkle burst (bigger for milestones), shown in the shared top-layer toast stack.
 * `celebrate()` can be called from anywhere; `<CelebrationHost />` is mounted once at the root.
 * Never modal: pointer events pass through, auto-dismisses, reduced motion → toast only.
 */
import { type CSSProperties, useEffect, useState } from 'react';

import { useFormat } from '@/domain/format';
import { useSettings } from '@/db/settings';
import { useT } from '@/i18n';

import styles from './celebrate.module.css';
import { Avatar } from './Avatar';
import { Icon, type IconName } from './Icon';
import { play } from './sound';
import { Text } from './Text';
import { Toast as TopLayer } from './Toast';

export type Celebration =
  | { kind: 'lesson'; name: string }
  | { kind: 'payment'; name: string; amountCents: number }
  | { kind: 'milestone'; count: number }
  | { kind: 'syllabus'; name: string };

type Listener = (c: Celebration) => void;
let listener: Listener | null = null;

/** Show a celebration (replaces any one still on screen) and play its chime. No-op until the host is mounted. */
export function celebrate(c: Celebration) {
  play(c.kind);
  listener?.(c);
}

function makeParticles(n: number, near: number, far: number, gravity: number): CSSProperties[] {
  return Array.from({ length: n }, (_, i) => {
    const a = (i / n) * Math.PI * 2 + Math.random() * 0.5;
    const d = near + Math.random() * (far - near);
    const s = 5 + Math.random() * 5;
    const round = Math.random() < 0.4;
    return {
      '--dx': `${Math.cos(a) * d}px`,
      '--dy': `${Math.sin(a) * d}px`,
      '--g': `${gravity * (0.6 + Math.random() * 0.8)}px`,
      '--rot': `${(Math.random() - 0.5) * 540}deg`,
      '--pw': `${s}px`,
      '--ph': `${round ? s : s * 0.55}px`,
      '--r': round ? '50%' : '2px',
      '--c': `var(--rainbow-${i % 7})`,
    } as CSSProperties;
  });
}

function Burst({ big }: { big: boolean }) {
  const [parts] = useState(() => (big ? makeParticles(40, 90, 230, 150) : makeParticles(16, 50, 110, 30)));
  return (
    <span className={styles.burst} style={{ '--dur': big ? '1500ms' : '1000ms' } as CSSProperties} aria-hidden>
      {parts.map((p, i) => (
        <span key={i} className={styles.piece} style={p} />
      ))}
    </span>
  );
}

function Toast({ item, onDone }: { item: Celebration; onDone: () => void }) {
  const t = useT();
  const f = useFormat();
  const { currency, teacherName, teacherAvatar } = useSettings();
  const big = item.kind === 'milestone' || item.kind === 'syllabus';
  const hold = big ? 2800 : 2000;
  useEffect(() => {
    const done = setTimeout(onDone, hold + 240);
    return () => clearTimeout(done);
  }, [hold, onDone]);

  const k = item.kind;
  const section = k === 'lesson' || k === 'payment' ? 'money' : k === 'milestone' ? 'today' : 'students';
  const icon: IconName = k === 'lesson' || k === 'payment' ? 'check' : k === 'milestone' ? 'award' : 'flag';
  const title = k === 'lesson' ? t('ui.celebrate.lesson.title') : k === 'payment' ? t('ui.celebrate.payment.title') : k === 'milestone' ? t('ui.celebrate.milestone.title', { count: item.count }) : t('ui.celebrate.syllabus.title');
  const body =
    k === 'lesson' ? item.name : k === 'payment' ? t('ui.celebrate.payment.body', { name: item.name, amount: f.money(item.amountCents, currency) }) : k === 'milestone' ? t('ui.celebrate.milestone.body') : t('ui.celebrate.syllabus.body', { name: item.name });

  return (
    <div role="status" data-section={section} className={[styles.toast, big && styles.big].filter(Boolean).join(' ')} style={{ '--hold': `${hold}ms` } as CSSProperties}>
      <span className={styles.badge} style={k === 'milestone' ? { background: 'var(--sun)' } : undefined}>
        <Icon name={icon} size={big ? 24 : 20} />
        <Burst big={big} />
        {k === 'lesson' && (teacherName.trim() || teacherAvatar) ? (
          <span className={styles.me} aria-hidden>
            <Avatar name="" seed="teacher" avatar={teacherAvatar} size={24} />
          </span>
        ) : null}
      </span>
      <span className={styles.text}>
        <Text variant={big ? 'heading' : 'bodyStrong'} as="span" lines={2}>
          {title}
        </Text>
        <Text variant="small" tone="muted" lines={2}>
          {body}
        </Text>
      </span>
    </div>
  );
}

export function CelebrationHost() {
  const [item, setItem] = useState<{ id: number; c: Celebration } | null>(null);
  useEffect(() => {
    let n = 0;
    listener = (c) => setItem({ id: ++n, c });
    return () => {
      listener = null;
    };
  }, []);
  if (!item) return null;
  return (
    <TopLayer>
      <Toast key={item.id} item={item.c} onDone={() => setItem((s) => (s?.id === item.id ? null : s))} />
    </TopLayer>
  );
}
