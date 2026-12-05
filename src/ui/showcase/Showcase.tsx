/** Dev-only component showcase at /__kit (not included in production builds). */
import { useState } from 'react';

import { useT } from '@/i18n';
import {
  Avatar, Badge, Button, Capped, Card, celebrate, Center, Chip, ChipGrid, closeSheet, confirm, Container, DateField, Divider, EmptyState, Field, Fill, Grid, Icon, IconBadge, IconButton, ListRow, Loading,
  Money, MultiSelect, Notice, Progress, RainbowRing, Row, Screen, ScrollRow, Section, SECTION_KEYS, type SectionKey, Segmented, Select, Sheet, Split, Stack, StickyHeader, Text, TimeField, Toggle,
} from '@/ui/kit';
import { ICONS } from '@/ui/icons';

import { StateMatrix } from './Matrix';
import styles from './showcase.module.css';

function Tile({ label, tall }: { label: string; tall?: boolean }) {
  return <div className={styles.tile} data-tall={tall ? '' : undefined}>{label}</div>;
}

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
        <ScrollRow>
          {SECTION_KEYS.map((k) => (
            <Chip key={k} label={k} selected={k === section} onClick={() => setSection(k)} />
          ))}
        </ScrollRow>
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
          <Row wrap gap="sm">
            <Money cents={cents} currency="TRY" variant="statLg" countUp />
            <Button label="Change amount" onClick={() => setCents(Math.round(Math.random() * 900000))} />
          </Row>
        </Card>
      </Section>

      <Section title="Buttons">
        <Card>
          <Row wrap gap="sm">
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
          </Row>
        </Card>
      </Section>

      <Section title="Chips">
        <Card>
          <Stack gap="md">
            <ScrollRow>
              {[30, 45, 60, 90, 120, 150, 180, 240, 300, 360].map((m, i) => (
                <Chip key={m} label={`${m} min`} selected={i === chip} onClick={() => setChip(i)} />
              ))}
            </ScrollRow>
            <ChipGrid columns={3}>
              <Chip label="Done" icon="check" selected />
              <Chip label="Cancelled" icon="x" />
              <Chip label="No-show" icon="slash" />
            </ChipGrid>
          </Stack>
        </Card>
      </Section>

      <Section title="Controls">
        <Card>
          <Stack gap="lg">
            <Segmented value={seg} onChange={setSeg} options={[{ value: 'day', label: 'Day' }, { value: 'week', label: 'Week' }, { value: 'month', label: 'Month' }]} />
            <Toggle label="Reminders" value={on} onChange={setOn} />
            <Field label="Name" placeholder="Student name" value={text} onChangeText={setText} hint="Hint text" />
            <Field label="Error" defaultValue="oops" error="Something is wrong" />
            <Field label="Notes" multiline placeholder="Notes" />
            <Grid columns={2} gap="lg">
              <DateField label="Date" value={date} onChange={setDate} />
              <TimeField label="Time" value={time} onChange={setTime} clearable />
            </Grid>
            <Select label="Student" value={pick} onChange={setPick} sections={SECTIONS} />
            <MultiSelect label="Members" values={multi} onChange={setMulti} options={OPTIONS} />
          </Stack>
        </Card>
      </Section>

      <Section title="Rows" icon="users" tint="students" action={<Button kind="ghost" label="Action" />}>
        <Card pad="none">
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
          <Row wrap gap="md">
            {['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'].map((s) => <Avatar key={s} name={s} seed={s} size={48} />)}
            {[0, 1, 2, 3, 4, 5, 6, 7].map((c) => <Avatar key={c} name="g" group color={c} size={44} />)}
            {[1, 2, 3, 6].map((n) => <Avatar key={n} name="Group" group color={n} size={56} members={FACES.slice(0, n)} />)}
          </Row>
          <Row gap="md" padY="md">
            {SECTION_KEYS.map((k) => <IconBadge key={k} icon="book-open" tint={k} />)}
            <RainbowRing width={64} radius={32} thickness={4}><Icon name="plus" size={28} /></RainbowRing>
          </Row>
        </Card>
      </Section>

      <Section title="Icons">
        <Card>
          <Row wrap gap="md">
            {(Object.keys(ICONS) as (keyof typeof ICONS)[]).map((n) => <Icon key={n} name={n} size={22} label={n} />)}
          </Row>
        </Card>
      </Section>

      <Section title="States">
        <Card><EmptyState icon="calendar" title="Nothing scheduled" body="Add a session to see it here." action={<Button kind="primary" icon="plus" label="Add" />} tint="calendar" /></Card>
        <Card><Loading /></Card>
        <Card><Progress ratio={0.6} label="Progress" /></Card>
      </Section>

      <Section title="Layout">
        <Stack gap="lg">
          <Card>
            <Text variant="label">Stack gap xs / md / xl, Row align and justify</Text>
            <Stack gap="md" padY="sm">
              <Stack gap="xs">{[1, 2].map((n) => <Tile key={n} label={`xs ${n}`} />)}</Stack>
              <Stack gap="md">{[1, 2].map((n) => <Tile key={n} label={`md ${n}`} />)}</Stack>
              <Stack gap="xl">{[1, 2].map((n) => <Tile key={n} label={`xl ${n}`} />)}</Stack>
              <Row justify="between"><Tile label="between" /><Tile label="between" /></Row>
              <Row gap="md" align="start"><Tile label="start" tall /><Tile label="start" /></Row>
              <Row gap="md"><Icon name="book-open" size={20} /><Fill><Text variant="bodyStrong" lines={1}>Fill takes the rest and truncates a very long title instead of widening the row</Text><Text variant="small" tone="muted">subtitle</Text></Fill><Badge label="Badge" tone="accent" /></Row>
            </Stack>
          </Card>
          <Card>
            <Text variant="label">Grid columns=3 · Grid min=140 (auto-fit)</Text>
            <Stack gap="md" padY="sm">
              <Grid columns={3} gap="sm">{[1, 2, 3, 4, 5, 6].map((n) => <Tile key={n} label={`${n}`} />)}</Grid>
              <Grid min={140} gap="sm">{[1, 2, 3, 4, 5].map((n) => <Tile key={n} label={`${n}`} />)}</Grid>
            </Stack>
          </Card>
          <Card>
            <Text variant="label">ScrollRow with and without fade · Container reading</Text>
            <Stack gap="md" padY="sm">
              <ScrollRow>{Array.from({ length: 14 }, (_, n) => <Chip key={n} label={`Chip ${n + 1}`} />)}</ScrollRow>
              <ScrollRow fade={false}>{Array.from({ length: 14 }, (_, n) => <Chip key={n} label={`Chip ${n + 1}`} />)}</ScrollRow>
              <Container><Tile label="Container reading (max 720)" /></Container>
            </Stack>
          </Card>
          <Card pad="none">
            <div className={styles.frame}>
              <Split master={<Stack gap="sm">{Array.from({ length: 20 }, (_, n) => <Tile key={n} label={`Master row ${n + 1}`} />)}</Stack>} masterWidth={220} masterLabel="Master">
                <div className={styles.paneScroll}>
                  <Stack gap="sm" pad="lg">{Array.from({ length: 24 }, (_, n) => <Tile key={n} label={`Detail row ${n + 1}`} />)}</Stack>
                </div>
              </Split>
            </div>
          </Card>
          <Card pad="none">
            <div className={styles.frame}>
              <div className={styles.paneScroll}>
                <Stack gap="sm" pad="lg" padY="none">
                  <StickyHeader bleed={false} divider><Row padY="sm" justify="between"><Text variant="heading">Sticky header</Text><Badge label="opaque" /></Row></StickyHeader>
                  {Array.from({ length: 24 }, (_, n) => <Tile key={n} label={`Row ${n + 1}`} />)}
                </Stack>
              </div>
            </div>
          </Card>
          <Card pad="none"><div className={styles.frame}><Center fill gap="sm"><Icon name="calendar" size={28} /><Text tone="muted">Center fill</Text></Center></div></Card>
        </Stack>
      </Section>

      <Section title="Surfaces">
        <Grid min={200} gap="md">
          {(['plain', 'alt', 'page', 'ghost', 'accent', 'warning', 'success', 'danger'] as const).map((tone) => (
            <Card key={tone} tone={tone} pad="md"><Text variant="label">{tone}</Text></Card>
          ))}
          {[0, 3, 6].map((c) => <Card key={c} color={c} pad="md" onClick={() => {}}><Text variant="label">identity {c} · interactive</Text></Card>)}
          <Card pad="md" tone="alt" interactive lift={false} press={false}><Text variant="label">interactive, lift and press off</Text></Card>
        </Grid>
        <Stack gap="sm" padY="md">
          <Row wrap gap="sm">{(['neutral', 'accent', 'strong', 'success', 'warning', 'danger'] as const).map((tone) => <Badge key={tone} label={tone} tone={tone} icon="check" />)}</Row>
          <Notice icon="alert-triangle">Warning notice with an icon</Notice>
          <Notice tone="success" icon="check" action={<Button kind="ghost" label="Undo" />}>Success notice with an action</Notice>
          <Notice tone="muted" plain icon="help-circle">Plain muted note</Notice>
        </Stack>
      </Section>

      <Section title="Date and time fields (empty, filled, longest values, narrow column)">
        <Card>
          <Stack gap="lg">
            {[130, 190, 390].map((w) => (
              <div key={w} className={styles.narrow} style={{ maxWidth: w }} data-testid={`datebox-${w}`}>
                <Grid columns={2} gap="sm" align="end">
                  <DateField label="Empty" value="" onChange={() => {}} />
                  <DateField label="Filled" value="2026-12-28" onChange={() => {}} />
                  <TimeField label="Empty" value={null} onChange={() => {}} />
                  <TimeField label="Filled" value="23:59" onChange={() => {}} />
                </Grid>
              </div>
            ))}
          </Stack>
        </Card>
      </Section>

      <Section title="Overlays">
        <Card>
          <Row wrap gap="sm">
            <Button label="Sheet" onClick={() => setSheet(true)} />
            <Button label="Celebrate lesson" onClick={() => celebrate({ kind: 'lesson', name: 'Ada' })} />
            <Button label="Celebrate milestone" onClick={() => celebrate({ kind: 'milestone', count: 50 })} />
            <Button label="Celebrate syllabus" onClick={() => celebrate({ kind: 'syllabus', name: 'Ada' })} />
            <Button label="Celebrate payment" onClick={() => celebrate({ kind: 'payment', name: 'Ada', amountCents: 45000 })} />
            <Button kind="danger" label="Confirm" onClick={async () => setAnswer(String(await confirm({ title: 'Delete lesson?', body: 'This cannot be undone.', confirmLabel: 'Delete', danger: true })))} />
            {answer ? <Text variant="small" tone="muted">confirm → {answer}</Text> : null}
          </Row>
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
