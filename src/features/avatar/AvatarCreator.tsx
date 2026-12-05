import { type KeyboardEvent, useEffect, useLayoutEffect, useRef, useState } from 'react';

import { useT } from '@/i18n';
import { Text } from '@/ui/kit';

import styles from './AvatarCreator.module.css';
import { Character, type CharacterView } from './Character';
import { BG_COLORS, COLORED_ACCESSORIES, GLASS_COLORS, HAIR_COLORS, EYE_COLORS, LIP_COLORS, OUTFIT_COLORS, SKINS, lum } from './parts';
import { randomAvatar, shuffleKeys } from './random';
import { type AvatarKey, type AvatarSpec, COUNTS } from './spec';

/**
 * One row of options: thumbnails of the option on the current character (`view` crops to the feature), or colour swatches.
 * `name` is the row label (avatar.row.*); "style" and "color" rows keep the plain "Option N" / "Color N" accessible names.
 * `when` greys the row out (but keeps its space, so tabs never change height) while it has no visible effect.
 */
interface Row {
  key: AvatarKey;
  name: string;
  view?: CharacterView;
  colors?: string[];
  order?: number[];
  when?: (v: AvatarSpec) => boolean;
}
const tile = (key: AvatarKey, name: string, view: CharacterView): Row => ({ key, name, view });
const swatch = (key: AvatarKey, name: string, colors: string[], order?: number[], when?: Row['when']): Row => ({ key, name, colors, order, when });

/** Light to dark, so the skin tones read as one ramp however they were added. */
const SKIN_ORDER = SKINS.map((_, i) => i).sort((a, b) => lum(SKINS[b]) - lum(SKINS[a]));

const TABS = [
  { id: 'hair', rows: [tile('hair', 'style', 'hair'), swatch('hairColor', 'color', HAIR_COLORS), tile('facialHair', 'facialHair', 'face')] },
  { id: 'face', rows: [tile('face', 'shape', 'face'), swatch('skin', 'skin', SKINS, SKIN_ORDER), tile('ears', 'ears', 'face'), tile('nose', 'nose', 'mouth')] },
  {
    id: 'eyes',
    rows: [tile('eyes', 'expression', 'face'), tile('eyeShape', 'eyeShape', 'eyes'), swatch('eyeColor', 'eyeColor', EYE_COLORS), tile('lashes', 'lashes', 'eyes'), tile('brows', 'brows', 'eyes')],
  },
  { id: 'mouth', rows: [tile('mouth', 'mouth', 'mouth'), swatch('lips', 'lips', LIP_COLORS)] },
  { id: 'details', rows: [tile('blush', 'blush', 'face'), tile('freckles', 'freckles', 'face'), tile('marks', 'marks', 'face')] },
  { id: 'glasses', rows: [tile('glasses', 'style', 'face'), swatch('glassesColor', 'frame', GLASS_COLORS, undefined, (v) => v.glasses > 0)] },
  { id: 'headwear', rows: [tile('headwear', 'style', 'head'), swatch('headwearColor', 'color', OUTFIT_COLORS, undefined, (v) => v.headwear > 0)] },
  {
    id: 'outfit',
    rows: [
      tile('outfit', 'style', 'body'),
      swatch('outfitColor', 'color', OUTFIT_COLORS),
      tile('outfitPattern', 'pattern', 'body'),
      tile('neckwear', 'neckwear', 'body'),
      swatch('neckwearColor', 'neckwearColor', OUTFIT_COLORS, undefined, (v) => v.neckwear > 0 && v.neckwear !== 5),
    ],
  },
  {
    id: 'extras',
    rows: [tile('accessory', 'style', 'head'), swatch('accessoryColor', 'color', OUTFIT_COLORS, undefined, (v) => COLORED_ACCESSORIES.has(v.accessory)), tile('earrings', 'earrings', 'face')],
  },
  { id: 'background', rows: [swatch('bg', 'color', BG_COLORS), tile('bgShape', 'shape', 'full'), tile('pattern', 'pattern', 'full')] },
] as const satisfies readonly { id: string; rows: readonly Row[] }[];

type TabId = (typeof TABS)[number]['id'];

/** Arrow keys, Home and End move focus through a group of buttons laid out in rows (a grid or a wrapped tab bar). */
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
 * Live preview, Randomize (everything) and Shuffle tab (this tab's fields), category tabs and option grids. Controlled: `value` in, `onChange` out.
 * `identity` is the student's colour index (0..7); randomizing then picks a matching background and harmonious clothes.
 * Layout is container-query driven (see the CSS): hosts only give it width.
 */
export function AvatarCreator({ value, onChange, identity }: { value: AvatarSpec; onChange: (v: AvatarSpec) => void; identity?: number }) {
  const t = useT();
  const [tab, setTab] = useState<TabId>('hair');
  const [rolls, setRolls] = useState(0);
  const tabs = useRef<HTMLDivElement>(null);
  const first = useRef(true);
  const root = useRef<HTMLDivElement>(null);
  const sentinel = useRef<HTMLSpanElement>(null);

  // `position: sticky` measures from the scroller's padding edge: stick that far above it so the block is flush with the top edge (no gap
  // where content scrolls past). Then flag the block once content scrolls under it, so the divider shows only then.
  useLayoutEffect(() => {
    const el = root.current;
    if (!el) return;
    const scroller = scrollerOf(el);
    if (scroller) el.style.setProperty('--creator-pad', getComputedStyle(scroller).paddingTop);
    const io = new IntersectionObserver(([e]) => root.current?.setAttribute('data-stuck', String(!e.isIntersecting && e.boundingClientRect.top < (e.rootBounds?.top ?? 0))), { root: scroller });
    io.observe(sentinel.current!);
    return () => io.disconnect();
  }, []);

  // Keep the chosen tab in view when the bar scrolls (never on the first render, so the host page does not jump).
  useEffect(() => {
    if (first.current) first.current = false;
    else tabs.current?.querySelector<HTMLElement>('[aria-pressed="true"]')?.scrollIntoView({ inline: 'nearest', block: 'nearest' });
  }, [tab]);

  const set = (patch: Partial<AvatarSpec>) => onChange({ ...value, ...patch });
  const randomize = () => {
    onChange(randomAvatar(Math.random, identity));
    setRolls(rolls + 1);
  };
  const current = TABS.find((x) => x.id === tab)!;
  const shuffle = () => onChange(shuffleKeys(value, current.rows.map((r) => r.key), identity));

  const label = (row: Row, n: number) => t(row.name === 'style' ? 'avatar.optionN' : row.name === 'color' ? 'avatar.colorN' : 'avatar.rowN', { n, row: t(`avatar.row.${row.name}`) });
  const options = (row: Row, live: boolean) => {
    const indexes = row.order ?? Array.from({ length: COUNTS[row.key] }, (_, i) => i);
    const off = row.when ? !row.when(value) : false;
    return (
      <div key={row.key} className={[styles.group, off && styles.dim].filter(Boolean).join(' ')} inert={off}>
        <Text variant="label" tone="muted">
          {t(`avatar.row.${row.name}`)}
        </Text>
        <div className={[styles.row, row.colors && styles.colors].filter(Boolean).join(' ')} role="group" aria-label={t(`avatar.row.${row.name}`)} onKeyDown={arrows}>
          {indexes.map((i) => {
            const on = value[row.key] === i;
            return row.colors ? (
              <button key={i} type="button" className={styles.swatch} aria-pressed={on} tabIndex={on ? 0 : -1} aria-label={label(row, i + 1)} onClick={() => set({ [row.key]: i })}>
                <span className={styles.dot} style={{ background: row.colors[i] }} />
              </button>
            ) : (
              // Inactive tabs keep empty tiles of the same size: the layout is identical without drawing hundreds of characters.
              <button key={i} type="button" className={styles.tile} aria-pressed={on} tabIndex={on ? 0 : -1} aria-label={label(row, i + 1)} onClick={() => set({ [row.key]: i })}>
                {live ? <Character spec={{ ...value, [row.key]: i }} size={64} view={row.view} /> : null}
              </button>
            );
          })}
        </div>
      </div>
    );
  };

  return (
    <div ref={root} className={styles.root} data-stuck="false">
      <div className={styles.creator}>
        <span ref={sentinel} className={styles.sentinel} aria-hidden />
        <div className={styles.pin}>
          <div className={styles.stage}>
            <div key={rolls} className={[styles.preview, rolls > 0 && styles.pop].filter(Boolean).join(' ')} role="img" aria-label={t('avatar.preview')}>
              <Character spec={value} size={200} />
            </div>
            <div className={styles.actions}>
              <button type="button" className={styles.random} onClick={randomize}>
                <span key={rolls} className={[styles.dice, rolls > 0 && styles.spin].filter(Boolean).join(' ')}>
                  <Dice />
                </span>
                {t('avatar.randomize')}
              </button>
              <button type="button" className={styles.rollTab} aria-label={t('avatar.shuffleTab', { tab: t(`avatar.tab.${tab}`) })} onClick={shuffle}>
                <Dice size={20} />
                {t('avatar.shuffle')}
              </button>
            </div>
          </div>
          <div ref={tabs} className={styles.tabs} role="group" aria-label={t('avatar.tabs')} onKeyDown={arrows}>
            {TABS.map(({ id }) => (
              <button key={id} type="button" className={styles.tab} aria-pressed={tab === id} tabIndex={tab === id ? 0 : -1} onClick={() => setTab(id)}>
                {t(`avatar.tab.${id}`)}
              </button>
            ))}
          </div>
        </div>
        <div className={styles.panels}>
          {TABS.map(({ id, rows }) => (
            <div key={id} className={[styles.panel, tab !== id && styles.off].filter(Boolean).join(' ')} inert={tab !== id} aria-hidden={tab !== id || undefined}>
              {rows.map((row) => options(row, tab === id))}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

/** Five-pip die (Feather has no dice icon). */
function Dice({ size = 24 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden>
      <rect x={2.5} y={2.5} width={19} height={19} rx={5.5} fill="none" stroke="currentColor" strokeWidth={2} />
      {[[8, 8], [16, 8], [12, 12], [8, 16], [16, 16]].map(([x, y]) => (
        <circle key={`${x}${y}`} cx={x} cy={y} r={1.5} fill="currentColor" />
      ))}
    </svg>
  );
}
