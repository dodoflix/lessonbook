import { type KeyboardEvent, type ReactNode, useEffect, useId, useRef, useState } from 'react';

import { fold } from '@/i18n/search';
import { useT } from '@/i18n';

import { Button, IconButton } from './Button';
import { Dialog } from './Dialog';
import dialog from './Dialog.module.css';
import { Icon } from './Icon';
import { isCoarse } from './layout';
import styles from './Select.module.css';
import { Text } from './Text';

export interface SelectOption {
  value: string;
  label: string;
  subtitle?: string;
  /** Avatar, icon… shown in rows and in the trigger when selected. */
  leading?: ReactNode;
  /** Extra searchable text. */
  keywords?: string;
}
export interface SelectSection {
  title?: string;
  options: SelectOption[];
}

export interface PickerProps {
  open: boolean;
  onClose: () => void;
  title: string;
  sections: SelectSection[];
  selected: string[];
  multiple?: boolean;
  /** Single: called, then the panel closes. Multiple: toggle this value. */
  onSelect: (value: string) => void;
}

/** The picker panel alone, for custom triggers: a searchable dialog with optional titled sections (Recent / All). */
export function Picker(props: PickerProps) {
  return props.open ? <Panel {...props} /> : null;
}

function Panel({ onClose, title, sections, selected, multiple, onSelect }: PickerProps) {
  const t = useT();
  const id = useId();
  const [q, setQ] = useState('');
  const listRef = useRef<HTMLDivElement>(null);

  const needle = fold(q.trim());
  // Searching flattens the sections: no headers, each match once.
  const seen = new Set<string>();
  const groups = sections
    .map((s) => ({
      title: needle ? undefined : s.title,
      options: s.options.filter((o) => {
        if (!needle) return true;
        if (seen.has(o.value) || !fold(`${o.label} ${o.subtitle ?? ''} ${o.keywords ?? ''}`).includes(needle)) return false;
        seen.add(o.value);
        return true;
      }),
    }))
    .filter((g) => g.options.length);
  const flat = groups.flatMap((g) => g.options);

  const [active, setActive] = useState(() => Math.max(0, sections.flatMap((s) => s.options).findIndex((o) => selected.includes(o.value))));
  const cur = Math.min(active, flat.length - 1);
  const optionId = (i: number) => `${id}-o${i}`;

  useEffect(() => {
    listRef.current?.querySelector(`[data-index="${cur}"]`)?.scrollIntoView({ block: 'nearest' });
  }, [cur, needle]);

  const onKeyDown = (e: KeyboardEvent, close: () => void) => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      setActive(Math.max(0, Math.min(flat.length - 1, cur + (e.key === 'ArrowDown' ? 1 : -1))));
    } else if (e.key === 'Enter' && !e.metaKey && !e.ctrlKey && flat[cur]) {
      e.preventDefault();
      choose(flat[cur].value, close);
    }
  };
  const choose = (value: string, close: () => void) => {
    onSelect(value);
    if (!multiple) close();
  };

  // Stable row numbers (keyboard cursor, aria ids): derived from the filtered list, not counted while rendering.
  const indexOf = new Map(flat.map((o, i) => [o, i]));
  // A touch screen would pop the keyboard over the list; the user taps the search field when they want it.
  const typeFirst = !isCoarse();
  return (
    <Dialog onClose={onClose} label={title} width={480}>
      {(close) => (
        <>
          <header data-grab className={dialog.header}>
            <IconButton icon="x" label={t('common.actions.close')} onClick={close} />
            <Text variant="heading" lines={1} className={dialog.title}>
              {title}
            </Text>
            {multiple ? <Button kind="primary" label={t('common.actions.done')} onClick={close} /> : <span className={dialog.spacer} />}
          </header>
          <div className={styles.searchWrap}>
            <label className={styles.search}>
              <Icon name="search" size={18} />
              <input
                autoFocus={typeFirst}
                data-autofocus={typeFirst || undefined}
                type="text"
                enterKeyHint="search"
                role="combobox"
                aria-expanded
                aria-controls={`${id}-list`}
                aria-activedescendant={flat.length ? optionId(cur) : undefined}
                aria-label={t('common.actions.search')}
                placeholder={t('common.actions.search')}
                value={q}
                onChange={(e) => setQ(e.target.value)}
                onKeyDown={(e) => onKeyDown(e, close)}
              />
            </label>
          </div>
          <div ref={listRef} id={`${id}-list`} role="listbox" aria-multiselectable={multiple} aria-label={title} className={styles.list}>
            {flat.length === 0 ? (
              <div className={styles.empty}>
                <Icon name="search" size={28} />
                <Text tone="muted">{t('ui.select.empty')}</Text>
              </div>
            ) : null}
            {groups.map((g, gi) => (
              <div key={gi} role="group" aria-label={g.title}>
                {g.title ? <div className={styles.head}>{g.title}</div> : null}
                {g.options.map((o) => {
                  const i = indexOf.get(o)!;
                  const on = selected.includes(o.value);
                  return (
                    <div key={o.value} id={optionId(i)} role="option" aria-selected={on} data-index={i} data-active={i === cur} className={styles.option} onClick={() => choose(o.value, close)} onMouseMove={() => setActive(i)}>
                      {multiple ? <span className={styles.box}>{on ? <Icon name="check" size={14} /> : null}</span> : o.leading}
                      {multiple ? o.leading : null}
                      <span className={styles.optionText}>
                        <Text variant="bodyStrong" lines={1}>
                          {o.label}
                        </Text>
                        {o.subtitle ? (
                          <Text variant="small" tone="muted" lines={1}>
                            {o.subtitle}
                          </Text>
                        ) : null}
                      </span>
                      {!multiple && on ? <Icon name="check" size={18} color="var(--accent)" /> : null}
                    </div>
                  );
                })}
              </div>
            ))}
          </div>
        </>
      )}
    </Dialog>
  );
}

function Trigger({ label, text, subtitle, leading, open, onClick, empty }: { label?: string; text: string; subtitle?: string; leading?: ReactNode; open: boolean; onClick: () => void; empty?: boolean }) {
  const id = useId();
  const buttonId = `${id}-button`;
  return (
    <div className={styles.field}>
      {label ? (
        <span id={id} className={styles.label}>
          {label}
        </span>
      ) : null}
      {/* Name = label + current value, so the visible text is part of the accessible name (WCAG 2.5.3). */}
      <button id={buttonId} type="button" aria-haspopup="dialog" aria-expanded={open} aria-labelledby={label ? `${id} ${buttonId}` : undefined} className={styles.trigger} onClick={onClick}>
        {leading}
        <span className={styles.triggerText}>
          <Text variant="body" lines={1} className={empty ? styles.placeholder : undefined}>
            {text}
          </Text>
          {subtitle ? (
            <Text variant="small" tone="muted" lines={1}>
              {subtitle}
            </Text>
          ) : null}
        </span>
        <span className={styles.chev}>
          <Icon name="chevron-down" size={18} />
        </span>
      </button>
    </div>
  );
}

interface FieldProps {
  label?: string;
  /** Panel title; defaults to `label`. */
  title?: string;
  placeholder?: string;
  options?: SelectOption[];
  sections?: SelectSection[];
}
const toSections = ({ options, sections }: FieldProps) => sections ?? [{ options: options ?? [] }];
const EMPTY = '—';

/** Pick one. `value` null = nothing chosen yet. */
export function Select({ value, onChange, ...rest }: FieldProps & { value: string | null; onChange: (value: string) => void }) {
  const [open, setOpen] = useState(false);
  const sections = toSections(rest);
  const current = sections.flatMap((s) => s.options).find((o) => o.value === value);
  return (
    <>
      <Trigger label={rest.label} text={current?.label ?? rest.placeholder ?? EMPTY} empty={!current} subtitle={current?.subtitle} leading={current?.leading} open={open} onClick={() => setOpen(true)} />
      <Picker open={open} onClose={() => setOpen(false)} title={rest.title ?? rest.label ?? ''} sections={sections} selected={value === null ? [] : [value]} onSelect={onChange} />
    </>
  );
}

/** Pick several; rows toggle, Done closes. The trigger shows the first names and a "+N" for the rest. */
export function MultiSelect({ values, onChange, ...rest }: FieldProps & { values: string[]; onChange: (values: string[]) => void }) {
  const [open, setOpen] = useState(false);
  const sections = toSections(rest);
  const names = sections
    .flatMap((s) => s.options)
    .filter((o) => values.includes(o.value))
    .map((o) => o.label);
  const text = names.length ? names.slice(0, 2).join(', ') + (names.length > 2 ? `, +${names.length - 2}` : '') : (rest.placeholder ?? EMPTY);
  return (
    <>
      <Trigger label={rest.label} text={text} empty={!names.length} open={open} onClick={() => setOpen(true)} />
      <Picker
        open={open}
        onClose={() => setOpen(false)}
        title={rest.title ?? rest.label ?? ''}
        sections={sections}
        selected={values}
        multiple
        onSelect={(v) => onChange(values.includes(v) ? values.filter((x) => x !== v) : [...values, v])}
      />
    </>
  );
}
