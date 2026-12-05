/** Dev-only component showcase at /__kit (not included in production builds). */
import { useState } from 'react';

import { useT } from '@/i18n';
import {
  Avatar, Button, closeSheet, confirm, Capped, Card, celebrate, Chip, ChipGrid, ChipRow, DateField, Divider, EmptyState, Field, Icon, IconBadge, IconButton, ListRow, Loading,
  Money, MultiSelect, Progress, RainbowRing, Screen, Section, SECTION_KEYS, type SectionKey, Segmented, Select, Sheet, Text, TimeField, Toggle,
} from '@/ui/kit';
import { ICONS } from '@/ui/icons';

import { StateMatrix } from './kit-matrix';
import styles from './kit.module.css';

const FACES = ['a', 'b', 'c', 'd', 'e', 'f'].map((id) => ({ seed: id, name: id }));

const OPTIONS = [
  { value: 'a', label: 'Ada Lovelace', subtitle: 'Math', leading: <Avatar name="Ada Lovelace" seed="a" size={32} /> },
  { value: 'b', label: 'Şule Yılmaz', subtitle: 'Turkish', leading: <Avatar name="Şule" seed="b" size={32} /> },
  { value: 'c', label: 'Çağla Demir', leading: <Avatar name="Çağla" seed="c" size={32} /> },
  { value: 'd', label: 'Ömer Kaya', leading: <Avatar name="Ömer" seed="d" size={32} /> },
  { value: 'e', label: 'İrem Aksoy', leading: <Avatar name="İrem" seed="e" size={32} /> },
];
const SECTIONS = [{ title: 'Recent', options: OPTIONS.slice(0, 2) }, { title: 'All', options: OPTIONS }];

export default function Kit() {
  const t = useT();
  const [section, setSection] = useState<SectionKey>('today');
  const [scheme, setScheme] = useState<'light dark' | 'light' | 'dark'>('light dark');
  const [seg, setSeg] = useState('week');
  const [on, setOn] = useState(true);
  const [chip, setChip] = useState(1);
  const [text, setText] = useState('');
  const [date, setDate] = useState('2026-03-14');
  const [time, setTime] = useState<string | null>('09:30');
  const [pick, setPick] = useState<string | null>('b');
  const [multi, setMulti] = useState<string[]>(['a']);
  const [sheet, setSheet] = useState(false);
  const [busy, setBusy] = useState(false);
  const [cents, setCents] = useState(125000);
  const [answer, setAnswer] = useState('');

  document.documentElement.style.colorScheme = scheme;

  return (
    <Screen title="Kit" subtitle={t('common.appName')} section={section} width="dashboard" actions={<Segmented aria-label="scheme" value={scheme} onChange={setScheme} options={[{ value: 'light dark', label: 'Auto' }, { value: 'light', label: 'Light' }, { value: 'dark', label: 'Dark' }]} />}>
      <Section title="Section">
        <ChipRow>
          {SECTION_KEYS.map((k) => (
            <Chip key={k} label={k} selected={k === section} onClick={() => setSection(k)} />
          ))}
        </ChipRow>
      </Section>

      <Section title="State matrix (light and dark)">
        <StateMatrix section={section} />
      </Section>

      <Section title="Type">
        <Card>
          <Text variant="display">Display Baloo</Text>
          <Text variant="title" as="p">Title — Çalışma Öğle Şükrü</Text>
          <Text variant="heading">Heading</Text>
          <Text as="p">Body Nunito: the quick brown fox jumps over the lazy dog. İıÖöÇçŞşĞğÜü</Text>
          <Text variant="bodyStrong" as="p">Body strong</Text>
          <Text variant="label" as="p">Label</Text>
          <Text variant="small" tone="muted" as="p">Small muted</Text>
          <Text variant="caption" tone="faint" as="p">Caption faint</Text>
          <div className={styles.demo}>
            <Money cents={cents} currency="TRY" variant="statLg" countUp />
            <Button label="Change amount" onClick={() => setCents(Math.round(Math.random() * 900000))} />
          </div>
        </Card>
      </Section>

      <Section title="Buttons">
        <Card className="stack">
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
            <Button kind="primary" label="Primary" />
            <Button kind="primary" icon="plus" label="With icon" />
            <Button label="Secondary" />
            <Button kind="ghost" label="Ghost" />
            <Button kind="danger" icon="trash-2" label="Danger" />
            <Button kind="primary" label="Disabled" disabled />
            <Button kind="primary" size="lg" label="Large" />
            <Button kind="primary" label="Loading" loading={busy} onClick={() => { setBusy(true); setTimeout(() => setBusy(false), 1500); }} />
            <IconButton icon="settings" label="Settings" />
            <IconButton icon="x" label="Close" />
          </div>
        </Card>
      </Section>

      <Section title="Chips">
        <Card>
          <div style={{ display: 'grid', gap: 12, gridTemplateColumns: 'minmax(0, 1fr)' }}>
            <ChipRow>
              {[30, 45, 60, 90, 120, 150, 180, 240, 300, 360].map((m, i) => (
                <Chip key={m} label={`${m} min`} selected={i === chip} onClick={() => setChip(i)} />
              ))}
            </ChipRow>
            <ChipGrid columns={3}>
              <Chip label="Done" icon="check" selected />
              <Chip label="Cancelled" icon="x" />
              <Chip label="No-show" icon="slash" />
            </ChipGrid>
          </div>
        </Card>
      </Section>

      <Section title="Controls">
        <Card>
          <div style={{ display: 'grid', gap: 16 }}>
            <Segmented value={seg} onChange={setSeg} options={[{ value: 'day', label: 'Day' }, { value: 'week', label: 'Week' }, { value: 'month', label: 'Month' }]} />
            <Toggle label="Reminders" value={on} onChange={setOn} />
            <Field label="Name" placeholder="Student name" value={text} onChangeText={setText} hint="Hint text" />
            <Field label="Error" defaultValue="oops" error="Something is wrong" />
            <Field label="Notes" multiline placeholder="Notes" />
            <div style={{ display: 'flex', gap: 16, flexWrap: 'wrap' }}>
              <DateField label="Date" value={date} onChange={setDate} />
              <TimeField label="Time" value={time} onChange={setTime} clearable />
            </div>
            <Select label="Student" value={pick} onChange={setPick} sections={SECTIONS} />
            <MultiSelect label="Members" values={multi} onChange={setMulti} options={OPTIONS} />
          </div>
        </Card>
      </Section>

      <Section title="Rows" icon="users" tint="students" action={<Button kind="ghost" label="Action" />}>
        <Card padded={false}>
          <ListRow index={0} title="Ada Lovelace" subtitle="Math · 60 min" leading={<Avatar name="Ada" seed="a" size={40} />} trailing={<Money cents={45000} currency="TRY" variant="label" />} chevron onClick={() => {}} />
          <ListRow index={1} title="Selected row" subtitle="Subtitle" leading={<Avatar name="Group" group color={3} size={40} />} selected onClick={() => {}} />
          <ListRow index={2} title="Static row" />
          <Divider />
          <Capped items={[1, 2, 3, 4, 5, 6, 7, 8]} limit={3}>
            {(shown) => shown.map((n) => <ListRow key={n} title={`Item ${n}`} />)}
          </Capped>
        </Card>
      </Section>

      <Section title="Avatars & badges">
        <Card>
          <div style={{ display: 'flex', gap: 12, alignItems: 'center', flexWrap: 'wrap' }}>
            {['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'].map((s) => <Avatar key={s} name={s} seed={s} size={48} />)}
            {[0, 1, 2, 3, 4, 5, 6, 7].map((c) => <Avatar key={c} name="g" group color={c} size={44} />)}
            {[1, 2, 3, 6].map((n) => <Avatar key={n} name="Group" group color={n} size={56} members={FACES.slice(0, n)} />)}
          </div>
          <div style={{ display: 'flex', gap: 12, marginTop: 12 }}>
            {SECTION_KEYS.map((k) => <IconBadge key={k} icon="book-open" tint={k} />)}
            <RainbowRing width={64} radius={32} thickness={4}><Icon name="plus" size={28} /></RainbowRing>
          </div>
        </Card>
      </Section>

      <Section title="Icons">
        <Card>
          <div style={{ display: 'flex', gap: 14, flexWrap: 'wrap', color: 'var(--muted)' }}>
            {(Object.keys(ICONS) as (keyof typeof ICONS)[]).map((n) => <Icon key={n} name={n} size={22} label={n} />)}
          </div>
        </Card>
      </Section>

      <Section title="States">
        <Card><EmptyState icon="calendar" title="Nothing scheduled" body="Add a session to see it here." action={<Button kind="primary" icon="plus" label="Add" />} tint="calendar" /></Card>
        <Card><Loading /></Card>
        <Card><Progress ratio={0.6} label="Progress" /></Card>
      </Section>

      <Section title="Overlays">
        <Card>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <Button label="Sheet" onClick={() => setSheet(true)} />
            <Button label="Celebrate lesson" onClick={() => celebrate({ kind: 'lesson', name: 'Ada' })} />
            <Button label="Celebrate milestone" onClick={() => celebrate({ kind: 'milestone', count: 50 })} />
            <Button label="Celebrate syllabus" onClick={() => celebrate({ kind: 'syllabus', name: 'Ada' })} />
            <Button label="Celebrate payment" onClick={() => celebrate({ kind: 'payment', name: 'Ada', amountCents: 45000 })} />
            <Button kind="danger" label="Confirm" onClick={async () => setAnswer(String(await confirm({ title: 'Delete lesson?', body: 'This cannot be undone.', confirmLabel: 'Delete', danger: true })))} />
            {answer ? <Text variant="small" tone="muted">confirm → {answer}</Text> : null}
          </div>
        </Card>
      </Section>

      {sheet ? (
        <Sheet title="Sheet title" onClose={() => setSheet(false)} primary={{ label: 'Save', onPress: () => closeSheet(), disabled: !text, hint: 'Enter a name to save' }}>
          <Field label="First field" autoFocus value={text} onChangeText={setText} />
          <Select label="Student" value={pick} onChange={setPick} sections={SECTIONS} />
          <Field label="Notes" multiline />
        </Sheet>
      ) : null}
    </Screen>
  );
}
