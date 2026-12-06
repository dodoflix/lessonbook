import { useState } from 'react';
import { useSearchParams } from 'react-router';

import { useSettings } from '@/db/settings';
import type { Account } from '@/domain/charges';
import { today } from '@/domain/dates';
import { useFormat } from '@/domain/format';
import { accountInfo, useLedger } from '@/features/money/balance';
import { DELIMITERS, defaultDelimiter, type Delimiter, exportHtml, fileStem, type Format, renderFile } from '@/features/money/export/files';
import { buildExport, dataBounds, type What } from '@/features/money/export/tables';
import { rangeOf } from '@/features/money/periods';
import { downloadBlob } from '@/features/money/share';
import { OwnerAvatar } from '@/features/people/OwnerAvatar';
import { LockedState } from '@/features/privacy/Lock';
import { useEarningsLock } from '@/features/privacy/lock';
import { useLanguage, useT } from '@/i18n';
import { closeModal } from '@/nav';
import { Chip, ChipGrid, closeSheet, DateField, Fill, printHtml, Row, Segmented, Sheet, Stack, Text } from '@/ui/kit';

const WHAT: What[] = ['lessons', 'payments', 'summary', 'all'];
const FORMATS: Format[] = ['xlsx', 'csv', 'pdf', 'json'];
type Mode = 'current' | 'custom' | 'all';

/**
 * Export earnings data as Excel, CSV, PDF or JSON. `?from=&to=` is the period the page behind shows; `?studentId=` / `?groupId=`
 * limits it to one person. The dates always show what will be exported: picking "All time" fills in the first and last day on file.
 */
export function Export() {
  const t = useT();
  const f = useFormat();
  const lang = useLanguage();
  const [params] = useSearchParams();
  const { currency, teacherName, payMode } = useSettings();
  const ledger = useLedger();
  const { locked } = useEarningsLock();
  const studentId = params.get('studentId');
  const groupId = params.get('groupId');
  const owner: Account | undefined = studentId ? { studentId } : groupId ? { groupId } : undefined;
  const from = params.get('from');
  const to = params.get('to');
  const shown = from && to ? { from, to } : null;
  const [what, setWhat] = useState<What>(owner ? 'all' : 'lessons');
  const [mode, setMode] = useState<Mode>(shown ? 'current' : 'all');
  const [custom, setCustom] = useState(() => shown ?? rangeOf('month', today()));
  const [format, setFormat] = useState<Format>('xlsx');
  const [delimiter, setDelimiter] = useState<Delimiter>(() => defaultDelimiter(lang));

  const title = t('money.export.title');
  if (!ledger) return null; // the sheet appears once, fully formed
  if (locked)
    return (
      <Sheet title={title} section="money" onClose={closeModal}>
        <LockedState />
      </Sheet>
    );

  const range = mode === 'current' && shown ? shown : mode === 'all' ? dataBounds(ledger, today()) : custom;
  const info = owner ? accountInfo(ledger, owner) : undefined;
  const edit = (r: Partial<typeof range>) => {
    setCustom({ ...range, ...r });
    setMode('custom');
  };

  const run = async () => {
    const exp = buildExport(ledger, { what, range, owner, balances: payMode !== 'payday' });
    if (format === 'pdf') {
      // The in-app preview opens over this sheet: stay put, so closing the preview returns to the same choices.
      if (await printHtml(exportHtml(exp, { currency, teacherName, period: `${f.date(range.from)} – ${f.date(range.to)}`, who: info?.name }))) return;
    } else {
      const file = renderFile(exp, format, {
        currency,
        delimiter,
        period: range,
        owner: info && { kind: info.isGroup ? 'group' : 'student', id: info.id, name: info.name },
        exportedAt: new Date().toISOString(),
        stem: fileStem(what, range, info?.name),
      });
      downloadBlob(file.blob, file.name);
    }
    closeSheet();
  };

  return (
    <Sheet stable title={title} section="money" onClose={closeModal} primary={{ label: t('money.export.submit'), onPress: run, disabled: range.from > range.to }}>
      <Stack gap="lg">
        {info ? (
          <Row gap="md">
            <OwnerAvatar name={info.name} avatar={info.avatar} seed={info.id} color={info.color} group={info.isGroup} />
            <Text variant="bodyStrong">{info.name}</Text>
          </Row>
        ) : null}

        <Stack gap="sm">
          <Text variant="label" tone="muted">
            {t('money.export.what.label')}
          </Text>
          <ChipGrid>
            {WHAT.map((k) => (
              <Chip key={k} label={t(`money.export.what.${k}`)} selected={k === what} onClick={() => setWhat(k)} />
            ))}
          </ChipGrid>
        </Stack>

        <Stack gap="sm">
          <Text variant="label" tone="muted">
            {t('money.export.period.label')}
          </Text>
          <Segmented
            aria-label={t('money.export.period.label')}
            value={mode}
            options={(shown ? (['current', 'custom', 'all'] as const) : (['custom', 'all'] as const)).map((m) => ({ value: m, label: t(`money.export.period.${m}`) }))}
            onChange={(m) => (m === 'custom' ? edit({}) : setMode(m))}
          />
          <Row>
            <Fill>
              <DateField label={t('money.export.period.from')} value={range.from} max={range.to} onChange={(v) => edit({ from: v })} />
            </Fill>
            <Fill>
              <DateField label={t('money.export.period.to')} value={range.to} min={range.from} onChange={(v) => edit({ to: v })} />
            </Fill>
          </Row>
        </Stack>

        <Stack gap="sm">
          <Text variant="label" tone="muted">
            {t('money.export.format.label')}
          </Text>
          <Segmented aria-label={t('money.export.format.label')} value={format} options={FORMATS.map((k) => ({ value: k, label: t(`money.export.format.${k}`) }))} onChange={setFormat} />
          <Segmented
            aria-label={t('money.export.delimiter.label')}
            value={delimiter}
            disabled={format !== 'csv'}
            options={DELIMITERS.map((d) => ({ value: d, label: t(d === ',' ? 'money.export.delimiter.comma' : 'money.export.delimiter.semicolon') }))}
            onChange={setDelimiter}
          />
          <Text variant="small" tone="muted" as="p">
            {t(`money.export.note.${format}`)}
          </Text>
        </Stack>
      </Stack>
    </Sheet>
  );
}
