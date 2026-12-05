import { createContext, type CSSProperties, type ReactNode, useContext } from 'react';
import { createPortal } from 'react-dom';

import { Avatar, Icon, type IconName, identity, Pop, Text } from '@/ui/kit';

import styles from './Onboarding.module.css';

/** Big rounded tile with an icon in an identity hue (`tone` 0..7). */
export function Hero({ icon, tone }: { icon: IconName; tone: number }) {
  return (
    <span style={identity(tone)} className={styles.hero}>
      <Icon name={icon} size={40} />
    </span>
  );
}

/**
 * Where a step's art goes: the side pane (an element) on wide screens, inline above the title (`false`) on phones.
 * `null` = wide but the pane is not mounted yet.
 */
export const ArtHost = createContext<HTMLElement | null | false>(false);

/**
 * The one frame every step uses: art (side pane or inline), title, a short helper line, then the step's controls.
 * `keepArt`: art that is a control (not decoration) stays on short screens, where decorative art is hidden to save room.
 * `still`: the art animates itself (no pop-in wrapper).
 */
export function Frame({ art, keepArt, still, title, hint, children }: { art?: ReactNode; keepArt?: boolean; still?: boolean; title: string; hint?: string; children?: ReactNode }) {
  const host = useContext(ArtHost);
  const node = still ? art : <Pop>{art}</Pop>;
  return (
    <>
      {!art || host === null ? null : host ? createPortal(node, host) : <div className={[styles.art, keepArt && styles.keep].filter(Boolean).join(' ')}>{node}</div>}
      <Heading title={title} subtitle={hint} />
      {children}
    </>
  );
}

export function Heading({ title, subtitle }: { title: string; subtitle?: string }) {
  return (
    <div className={styles.heading}>
      <Text as="h1" variant="title" tabIndex={-1}>
        {title}
      </Text>
      {subtitle ? <Text tone="muted">{subtitle}</Text> : null}
    </div>
  );
}

/** One radio tile of a group (`name` ties them together); the native radio covers the tile, so keyboard and screen readers get a real radio group. */
export function Choice({ name, value, checked, onSelect, className, children }: { name: string; value: string; checked: boolean; onSelect: () => void; className?: string; children: ReactNode }) {
  return (
    <label className={[styles.choice, className].filter(Boolean).join(' ')}>
      <input type="radio" name={name} value={value} checked={checked} onChange={onSelect} />
      {children}
      <span className={styles.tick} aria-hidden>
        <Icon name="check" size={14} />
      </span>
    </label>
  );
}

/** Icon (identity hue `tone` 0..7), one-word title, tiny hint. Two of these side by side carry a whole decision. */
export function ChoiceCard({ icon, tone, title, hint, ...choice }: { icon: IconName; tone: number; title: string; hint?: string; name: string; value: string; checked: boolean; onSelect: () => void }) {
  return (
    <Choice {...choice}>
      <span className={styles.tile} style={identity(tone)}>
        <Icon name={icon} size={28} />
      </span>
      <Text variant="bodyStrong">{title}</Text>
      {hint ? (
        <Text variant="small" tone="muted">
          {hint}
        </Text>
      ) : null}
    </Choice>
  );
}

const CREW = [
  { seed: 'crew-a', size: 64, lift: 14 },
  { seed: 'crew-b', size: 78, lift: 4 },
  { seed: 'crew-c', size: 96, lift: 0 },
  { seed: 'crew-d', size: 78, lift: 4 },
  { seed: 'crew-e', size: 64, lift: 14 },
];

/** A little group of characters popping in and bobbing, like they're waving hello. */
export function Crew() {
  return (
    <div className={styles.crew} aria-hidden>
      {CREW.map((p, i) => (
        <Pop key={p.seed} delay={i * 90} className={styles.member}>
          <div className={styles.bob} style={{ marginBottom: p.lift, animationDelay: `${600 + i * 140}ms` } as CSSProperties}>
            <span className={styles.ring}>
              <Avatar name="" seed={p.seed} size={p.size} />
            </span>
          </div>
        </Pop>
      ))}
    </div>
  );
}

const PIECES = 56;

/** One-shot, non-interactive burst from the centre (golden-angle fan, deterministic). Hidden under reduced motion. */
export function Confetti() {
  return (
    <span className={styles.confetti} aria-hidden>
      {Array.from({ length: PIECES }, (_, i) => {
        const angle = i * 2.399963;
        const dist = 130 + ((i * 37) % 150);
        const round = i % 3 === 0;
        return (
          <span
            key={i}
            className={styles.piece}
            style={
              {
                '--dx': `${Math.cos(angle) * dist}px`,
                '--dy': `${Math.sin(angle) * dist}px`,
                '--rot': `${i % 2 ? 260 : -260}deg`,
                '--pw': `${round ? 12 : 8}px`,
                '--ph': `${round ? 12 : 16}px`,
                '--r': round ? '50%' : '2px',
                '--c': `var(--rainbow-${i % 7})`,
                '--dur': `${1300 + (i % 5) * 120}ms`,
                '--delay': `${(i % 8) * 30}ms`,
              } as CSSProperties
            }
          />
        );
      })}
    </span>
  );
}
