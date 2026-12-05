import { type CSSProperties, type KeyboardEvent, type ReactNode, useEffect, useRef } from 'react';

import { ScrollRow } from '../ScrollRow';
import { Text } from '../Text';
import styles from './AvatarEditor.module.css';

/** Arrow keys, Home and End move focus through a group of buttons laid out in rows (an option grid, or the one-line tab bar). */
function arrows(e: KeyboardEvent<HTMLElement>) {
  const items = [...e.currentTarget.querySelectorAll<HTMLElement>('button:not(:disabled)')];
  const at = items.indexOf(e.target as HTMLElement);
  if (at < 0) return;
  const cols = items.filter((b) => b.offsetTop === items[0].offsetTop).length;
  const to = { ArrowRight: at + 1, ArrowLeft: at - 1, ArrowDown: at + cols, ArrowUp: at - cols, Home: 0, End: items.length - 1 }[e.key];
  if (to === undefined || to < 0 || to >= items.length) return;
  e.preventDefault();
  items[to].focus();
}

/** The nearest ancestor that scrolls vertically (null: the page). */
function scrollerOf(el: HTMLElement) {
  for (let p = el.parentElement; p; p = p.parentElement) {
    const o = getComputedStyle(p).overflowY;
    if (o === 'auto' || o === 'scroll') return p;
  }
  return null;
}

/**
 * The layout of a character editor: a pinned stage (round `preview`, two `actions`) and a tab bar, then the option `children` (`AvatarPanel`s).
 * Under 640px of width the stage and the tabs are one block pinned to the top of the surrounding scroller; from 640px the stage is a left column
 * and the tabs and options sit on the right (a container query, so every host behaves the same: it only has to give width).
 * The host scroller publishes `--scroll-pt`, `--scroll-px` and `--scroll-bg` (the kit's sticky convention), so the pinned part sits flush with
 * the scroller's top and nothing shows through it. `popKey` > 0 plays a small pop each time it changes; `activeTab` keeps the chosen chip in view.
 */
export function AvatarEditor({ preview, previewLabel, popKey = 0, actions, tabs, tabsLabel, activeTab, children }: { preview: ReactNode; previewLabel: string; popKey?: number; actions: ReactNode; tabs: ReactNode; tabsLabel: string; activeTab: string; children: ReactNode }) {
  const root = useRef<HTMLDivElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  const tabBar = useRef<HTMLDivElement>(null);
  const first = useRef(true);

  // Flag the pinned block once content scrolls under it, so its divider shows only then. Read from the stage's real position (not from the
  // host's padding), so it is exact in every host.
  useEffect(() => {
    const el = root.current!;
    const scroller = scrollerOf(el);
    if (!scroller) return;
    const update = () => {
      const edge = scroller.getBoundingClientRect().top + scroller.clientTop;
      el.dataset.stuck = String(scroller.scrollTop > 0 && stage.current!.getBoundingClientRect().top <= edge + 0.5);
    };
    update();
    scroller.addEventListener('scroll', update, { passive: true });
    return () => scroller.removeEventListener('scroll', update);
  }, []);

  // Keep the chosen tab in view when the bar scrolls (never on the first render, so the host page does not jump).
  useEffect(() => {
    if (first.current) first.current = false;
    else tabBar.current?.querySelector<HTMLElement>('[aria-pressed="true"]')?.scrollIntoView({ inline: 'nearest', block: 'nearest' });
  }, [activeTab]);

  return (
    <div ref={root} className={styles.root}>
      <div className={styles.editor}>
        <div className={styles.pin}>
          <div ref={stage} className={styles.stage}>
            <div key={popKey} className={popKey > 0 ? `${styles.preview} ${styles.pop}` : styles.preview} role="img" aria-label={previewLabel}>
              {preview}
            </div>
            <div className={styles.actions}>{actions}</div>
          </div>
          <div ref={tabBar} className={styles.tabs}>
            <ScrollRow label={tabsLabel} onKeyDown={arrows}>
              {tabs}
            </ScrollRow>
          </div>
        </div>
        <div className={styles.panels}>{children}</div>
      </div>
    </div>
  );
}

/** A pill button with a five-pip die (Feather has no dice icon): `tone="soft"` is the accent wash, `alt` the quiet grey. `spin` > 0 turns the die each time it changes. `a11y` overrides the accessible name. */
export function DiceButton({ label, a11y, tone = 'alt', iconSize = 24, spin = 0, onClick }: { label: string; a11y?: string; tone?: 'soft' | 'alt'; iconSize?: number; spin?: number; onClick: () => void }) {
  return (
    <button type="button" className={styles.roll} data-tone={tone} aria-label={a11y} onClick={onClick}>
      <span key={spin} className={spin > 0 ? `${styles.dice} ${styles.spin}` : styles.dice}>
        <svg width={iconSize} height={iconSize} viewBox="0 0 24 24" aria-hidden>
          <rect x={2.5} y={2.5} width={19} height={19} rx={5.5} fill="none" stroke="currentColor" strokeWidth={2} />
          {[[8, 8], [16, 8], [12, 12], [8, 16], [16, 16]].map(([x, y]) => (
            <circle key={`${x}${y}`} cx={x} cy={y} r={1.5} fill="currentColor" />
          ))}
        </svg>
      </span>
      {label}
    </button>
  );
}

/** One tab's options. All panels share one grid cell, so the editor keeps the height of the tallest and switching tabs shifts nothing; inactive ones are inert and transparent. */
export function AvatarPanel({ active, children }: { active: boolean; children: ReactNode }) {
  return (
    <div className={styles.panel} data-off={active ? undefined : ''} inert={!active} aria-hidden={!active || undefined}>
      {children}
    </div>
  );
}

/** A labelled row of options. `off` dims it (but keeps its space, so tabs never change height) while its choice has no visible effect. */
export function OptionGroup({ label, off, children }: { label: string; off?: boolean; children: ReactNode }) {
  return (
    <div className={styles.group} data-off={off ? '' : undefined} inert={off}>
      <Text variant="label" tone="muted">
        {label}
      </Text>
      {children}
    </div>
  );
}

/** The option buttons of a group: columns follow the width, tiles keep one size, arrow keys move focus. `colors`: the smaller swatch grid. */
export function OptionGrid({ label, colors, children }: { label: string; colors?: boolean; children: ReactNode }) {
  return (
    <div className={styles.options} data-colors={colors ? '' : undefined} role="group" aria-label={label} onKeyDown={arrows}>
      {children}
    </div>
  );
}

/** A square option (a thumbnail of the part). Roving focus: only the selected one is a tab stop. */
export function OptionTile({ selected, label, onClick, children }: { selected: boolean; label: string; onClick: () => void; children?: ReactNode }) {
  return (
    <button type="button" className={styles.tile} aria-pressed={selected} tabIndex={selected ? 0 : -1} aria-label={label} onClick={onClick}>
      {children}
    </button>
  );
}

/** A colour option. */
export function OptionSwatch({ selected, color, label, onClick }: { selected: boolean; color: string; label: string; onClick: () => void }) {
  return (
    <button type="button" className={styles.swatch} aria-pressed={selected} tabIndex={selected ? 0 : -1} aria-label={label} onClick={onClick}>
      <span className={styles.dot} style={{ '--swatch': color } as CSSProperties} />
    </button>
  );
}
