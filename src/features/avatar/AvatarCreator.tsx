import { type ReactNode, useState } from 'react';

import { useT } from '@/i18n';
import { Chip } from '@/ui/kit';

import styles from './AvatarCreator.module.css';
import { Character, type CharacterView } from './Character';
import { BG_COLORS, HAIR_COLORS, OUTFIT_COLORS, SKINS } from './parts';
import { type AvatarKey, type AvatarSpec, COUNTS, randomAvatar } from './spec';

type Tab = 'hair' | 'face' | 'glasses' | 'outfit' | 'extras' | 'background';
const TABS: Tab[] = ['hair', 'face', 'glasses', 'outfit', 'extras', 'background'];
/** Accessories drawn in the chosen colour (the rest have fixed colours). */
const COLORED_ACCESSORY = new Set([1, 2, 3, 6, 7]);

/** Big live preview + randomize + category tabs. Controlled: `value` in, `onChange` out. */
export function AvatarCreator({ value, onChange }: { value: AvatarSpec; onChange: (v: AvatarSpec) => void }) {
  const t = useT();
  const [tab, setTab] = useState<Tab>('hair');
  const [rolls, setRolls] = useState(0);

  const set = (patch: Partial<AvatarSpec>) => onChange({ ...value, ...patch });
  const randomize = () => {
    onChange(randomAvatar());
    setRolls(rolls + 1);
  };

  const tiles = (key: AvatarKey, view: CharacterView) => (
    <div className={styles.row}>
      {Array.from({ length: COUNTS[key] }, (_, i) => (
        <button key={i} type="button" className={styles.tile} aria-pressed={value[key] === i} aria-label={t('avatar.optionN', { n: i + 1 })} onClick={() => set({ [key]: i })}>
          <Character spec={{ ...value, [key]: i }} size={58} view={view} />
        </button>
      ))}
    </div>
  );
  const swatches = (key: AvatarKey, colors: string[]) => (
    <div className={styles.row}>
      {colors.map((color, i) => (
        <button key={i} type="button" className={styles.swatch} aria-pressed={value[key] === i} aria-label={t('avatar.colorN', { n: i + 1 })} onClick={() => set({ [key]: i })}>
          <span className={styles.dot} style={{ background: color }} />
        </button>
      ))}
    </div>
  );
  const labeled = (label: string, node: ReactNode, show = true) =>
    show ? (
      <div className={styles.group}>
        <span className={styles.label}>
          {label}
        </span>
        {node}
      </div>
    ) : null;

  const panels: Record<Tab, ReactNode> = {
    hair: (
      <>
        {labeled(t('avatar.row.style'), tiles('hair', 'hair'))}
        {labeled(t('avatar.row.color'), swatches('hairColor', HAIR_COLORS))}
      </>
    ),
    face: (
      <>
        {labeled(t('avatar.row.expression'), tiles('eyes', 'face'))}
        {labeled(t('avatar.row.skin'), swatches('skin', SKINS))}
        {labeled(t('avatar.row.shape'), tiles('face', 'face'))}
      </>
    ),
    glasses: labeled(t('avatar.row.style'), tiles('glasses', 'face')),
    outfit: (
      <>
        {labeled(t('avatar.row.style'), tiles('outfit', 'body'))}
        {labeled(t('avatar.row.color'), swatches('outfitColor', OUTFIT_COLORS))}
      </>
    ),
    extras: (
      <>
        {labeled(t('avatar.row.style'), tiles('accessory', 'hair'))}
        {labeled(t('avatar.row.color'), swatches('accessoryColor', OUTFIT_COLORS), COLORED_ACCESSORY.has(value.accessory))}
      </>
    ),
    background: (
      <>
        {labeled(t('avatar.row.color'), swatches('bg', BG_COLORS))}
        {labeled(t('avatar.row.pattern'), tiles('pattern', 'full'))}
      </>
    ),
  };

  return (
    <div className={styles.creator}>
      <div className={styles.stage}>
        <div key={rolls} className={[styles.preview, rolls > 0 && styles.pop].filter(Boolean).join(' ')} role="img" aria-label={t('avatar.preview')}>
          <Character spec={value} size={160} />
        </div>
        <button type="button" className={styles.random} onClick={randomize}>
          <span key={rolls} className={[styles.dice, rolls > 0 && styles.spin].filter(Boolean).join(' ')}>
            <Dice />
          </span>
          {t('avatar.randomize')}
        </button>
      </div>
      <div className={styles.tabs}>
        {TABS.map((id) => (
          <Chip key={id} label={t(`avatar.tab.${id}`)} selected={tab === id} onClick={() => setTab(id)} />
        ))}
      </div>
      <div className={styles.panels}>
        {TABS.map((id) => (
          <div key={id} className={[styles.panel, tab !== id && styles.off].filter(Boolean).join(' ')} inert={tab !== id} aria-hidden={tab !== id || undefined}>
            {panels[id]}
          </div>
        ))}
      </div>
    </div>
  );
}

/** Five-pip die (Feather has no dice icon). */
function Dice() {
  return (
    <svg width={24} height={24} viewBox="0 0 24 24" aria-hidden>
      <rect x={2.5} y={2.5} width={19} height={19} rx={5.5} fill="none" stroke="currentColor" strokeWidth={2} />
      {[[8, 8], [16, 8], [12, 12], [8, 16], [16, 16]].map(([x, y]) => (
        <circle key={`${x}${y}`} cx={x} cy={y} r={1.5} fill="currentColor" />
      ))}
    </svg>
  );
}
