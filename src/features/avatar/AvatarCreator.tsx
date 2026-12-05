import { useState } from 'react';

import { useT } from '@/i18n';
import { AvatarEditor, AvatarPanel, Chip, DiceButton, OptionGrid, OptionGroup, OptionSwatch, OptionTile } from '@/ui/kit';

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

/**
 * Live preview, Randomize (everything) and Shuffle tab (this tab's fields), category tabs and option grids. Controlled: `value` in, `onChange` out.
 * `identity` is the student's colour index (0..7); randomizing then picks a matching background and harmonious clothes.
 * The layout is the kit's `AvatarEditor` (container-query driven): hosts only give it width.
 */
export function AvatarCreator({ value, onChange, identity }: { value: AvatarSpec; onChange: (v: AvatarSpec) => void; identity?: number }) {
  const t = useT();
  const [tab, setTab] = useState<TabId>('hair');
  const [rolls, setRolls] = useState(0);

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
      <OptionGroup key={row.key} label={t(`avatar.row.${row.name}`)} off={off}>
        <OptionGrid label={t(`avatar.row.${row.name}`)} colors={!!row.colors}>
          {indexes.map((i) => {
            const on = value[row.key] === i;
            return row.colors ? (
              <OptionSwatch key={i} selected={on} color={row.colors[i]} label={label(row, i + 1)} onClick={() => set({ [row.key]: i })} />
            ) : (
              // Inactive tabs keep empty tiles of the same size: the layout is identical without drawing hundreds of characters.
              <OptionTile key={i} selected={on} label={label(row, i + 1)} onClick={() => set({ [row.key]: i })}>
                {live ? <Character spec={{ ...value, [row.key]: i }} size={64} view={row.view} /> : null}
              </OptionTile>
            );
          })}
        </OptionGrid>
      </OptionGroup>
    );
  };

  return (
    <AvatarEditor
      preview={<Character spec={value} size={200} />}
      previewLabel={t('avatar.preview')}
      popKey={rolls}
      actions={
        <>
          <DiceButton tone="soft" label={t('avatar.randomize')} spin={rolls} onClick={randomize} />
          <DiceButton iconSize={20} label={t('avatar.shuffle')} a11y={t('avatar.shuffleTab', { tab: t(`avatar.tab.${tab}`) })} onClick={shuffle} />
        </>
      }
      tabs={TABS.map(({ id }) => (
        <Chip key={id} label={t(`avatar.tab.${id}`)} selected={tab === id} tabIndex={tab === id ? 0 : -1} onClick={() => setTab(id)} />
      ))}
      tabsLabel={t('avatar.tabs')}
      activeTab={tab}>
      {TABS.map(({ id, rows }) => (
        <AvatarPanel key={id} active={tab === id}>
          {rows.map((row) => options(row, tab === id))}
        </AvatarPanel>
      ))}
    </AvatarEditor>
  );
}
