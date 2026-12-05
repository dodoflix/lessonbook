/**
 * /__kit state matrix: every control in rest, hover, focus, active, disabled, loading and error, in light and dark.
 * Hover, focus and active cannot be held by a real pointer, so a `data-force` wrapper pins them: components ship
 * `[data-force='hover'] .x` twins of their `:hover` / `:active` rules, and the focus ring is drawn by showcase.module.css.
 */
import type { ReactNode } from 'react';

import { Button, Card, Chip, DateField, Field, IconButton, ListRow, Segmented, Select, type SectionKey, Toggle } from '@/ui/kit';

import styles from './showcase.module.css';

const STATES = ['rest', 'hover', 'focus', 'active', 'disabled', 'loading', 'error'] as const;
type State = (typeof STATES)[number];
type Row = [name: string, render: (s: State) => ReactNode | undefined];

const noop = () => {};
const OPTS = [{ value: 'a', label: 'Left' }, { value: 'b', label: 'Right' }];
const PICK = [{ value: 'a', label: 'Ada Lovelace' }];

const button = (kind: 'primary' | 'secondary' | 'ghost' | 'danger'): Row => [`Button ${kind}`, (s) => (s === 'error' ? undefined : <Button kind={kind} label="Label" icon="plus" disabled={s === 'disabled'} loading={s === 'loading'} />)];

const ROWS: Row[] = [
  button('primary'),
  button('secondary'),
  button('ghost'),
  button('danger'),
  ['IconButton', (s) => (s === 'loading' || s === 'error' ? undefined : <IconButton icon="settings" label="Settings" disabled={s === 'disabled'} />)],
  ['Chip', (s) => (s === 'loading' || s === 'error' ? undefined : <Chip label="45 min" disabled={s === 'disabled'} />)],
  ['Chip selected', (s) => (s === 'loading' || s === 'error' ? undefined : <Chip label="45 min" selected disabled={s === 'disabled'} />)],
  ['Segmented', (s) => (s === 'hover' || s === 'active' || s === 'loading' || s === 'error' ? undefined : <Segmented aria-label={`segmented ${s}`} value="a" options={OPTS} onChange={noop} disabled={s === 'disabled'} />)],
  ['Toggle on', (s) => (s === 'hover' || s === 'active' || s === 'loading' || s === 'error' ? undefined : <Toggle label="On" value onChange={noop} disabled={s === 'disabled'} />)],
  ['Toggle off', (s) => (s === 'hover' || s === 'active' || s === 'loading' || s === 'error' ? undefined : <Toggle label="Off" value={false} onChange={noop} disabled={s === 'disabled'} />)],
  ['Field', (s) => (s === 'hover' || s === 'active' || s === 'loading' ? undefined : <Field aria-label={`field ${s}`} placeholder="Name" disabled={s === 'disabled'} error={s === 'error' ? 'Required' : undefined} />)],
  ['Select', (s) => (s === 'hover' || s === 'active' || s === 'disabled' || s === 'loading' || s === 'error' ? undefined : <Select label="" value="a" options={PICK} onChange={noop} />)],
  ['DateField', (s) => (s === 'hover' || s === 'active' || s === 'loading' || s === 'error' ? undefined : <DateField aria-label={`date ${s}`} value="2026-03-14" onChange={noop} />)],
  ['ListRow', (s) => (s === 'disabled' || s === 'loading' || s === 'error' ? undefined : <ListRow title="Ada" subtitle="Math" onClick={noop} />)],
  ['Card (interactive)', (s) => (s === 'disabled' || s === 'loading' || s === 'error' ? undefined : <Card onClick={noop}>Card</Card>)],
];

function Table({ scheme, section }: { scheme: 'light' | 'dark'; section: SectionKey }) {
  return (
    <div className={styles.scheme} style={{ colorScheme: scheme }} data-section={section}>
      <table className={styles.matrix} aria-label={`State matrix, ${scheme}`}>
        <caption>{scheme}</caption>
        <thead>
          <tr>
            <th scope="col">Control</th>
            {STATES.map((s) => (
              <th key={s} scope="col">
                {s}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {ROWS.map(([name, render]) => (
            <tr key={name}>
              <th scope="row">{name}</th>
              {STATES.map((s) => {
                const cell = render(s);
                return (
                  <td key={s} data-force={cell ? s : undefined}>
                    {cell ?? <span className={styles.na}>–</span>}
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function StateMatrix({ section }: { section: SectionKey }) {
  return (
    <div className={styles.matrices}>
      <Table scheme="light" section={section} />
      <Table scheme="dark" section={section} />
    </div>
  );
}
