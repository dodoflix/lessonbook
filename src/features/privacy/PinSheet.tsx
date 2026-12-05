/**
 * The PIN sheets: unlock, set (turn on), change and turn off. `askPin(mode)` resolves `true` once the action went through
 * (Esc, backdrop or X → `false`); `<PinHost />` (mounted once in App) shows the sheet.
 */
import { useEffect, useRef, useState } from 'react';

import { useT } from '@/i18n';
import { Button, closeSheet, confirm, Field, Sheet, Text } from '@/ui/kit';

import { type Attempt, checkPin, clearPin, setPin, unlock } from './lock';
import { PIN_PATTERN } from './pin';
import styles from './Privacy.module.css';

export type PinMode = 'unlock' | 'setup' | 'change' | 'disable';

type Pending = { id: number; mode: PinMode; resolve: (ok: boolean) => void };
let show: ((p: Pending) => void) | null = null;
let n = 0;

export function askPin(mode: PinMode): Promise<boolean> {
  return new Promise((resolve) => (show ? show({ id: ++n, mode, resolve }) : resolve(false)));
}

export function PinHost() {
  const t = useT();
  const [pending, setPending] = useState<Pending | null>(null);
  const [forgot, setForgot] = useState(false);
  const answer = useRef(false);
  useEffect(() => {
    show = (p) => {
      answer.current = false;
      setForgot(false);
      setPending((prev) => {
        prev?.resolve(false);
        return p;
      });
    };
    return () => {
      show = null;
    };
  }, []);
  if (!pending) return null;
  const { mode } = pending;
  const finish = () => {
    answer.current = true;
    closeSheet();
  };
  return (
    <Sheet
      key={pending.id}
      section="money"
      title={t(forgot ? 'privacy.forgot.title' : `privacy.${mode}.title`)}
      width={400}
      onClose={() => {
        pending.resolve(answer.current);
        setPending(null);
      }}>
      {forgot ? <Forgot back={() => setForgot(false)} reset={finish} /> : <PinForm mode={mode} done={finish} forgot={() => setForgot(true)} />}
    </Sheet>
  );
}

const digits = (s: string) => s.replace(/\D/g, '').slice(0, 6);

function PinForm({ mode, done, forgot }: { mode: PinMode; done: () => void; forgot: () => void }) {
  const t = useT();
  const [v, setV] = useState({ current: '', next: '', again: '' });
  const [error, setError] = useState<string>();
  const [shakes, setShakes] = useState(0);
  const [busy, setBusy] = useState(false);
  const needCurrent = mode !== 'setup';
  const needNew = mode === 'setup' || mode === 'change';
  const mismatch = v.again.length >= v.next.length && v.again !== v.next;
  const valid = (!needCurrent || PIN_PATTERN.test(v.current)) && (!needNew || (PIN_PATTERN.test(v.next) && v.again === v.next));
  const set = (k: keyof typeof v) => (text: string) => {
    setError(undefined);
    setV((prev) => ({ ...prev, [k]: digits(text) }));
  };

  const refused = ({ waitMs }: Extract<Attempt, { ok: false }>) => {
    setShakes((s) => s + 1);
    setV((prev) => ({ ...prev, current: '' }));
    const secs = Math.ceil(waitMs / 1000);
    setError(!waitMs ? t('privacy.wrong') : secs < 60 ? t('privacy.waitSeconds', { count: secs }) : t('privacy.waitMinutes', { count: Math.ceil(secs / 60) }));
  };

  const submit = async () => {
    if (!valid || busy) return;
    setBusy(true);
    try {
      if (needCurrent) {
        const r = await (mode === 'unlock' ? unlock : checkPin)(v.current);
        if (!r.ok) return refused(r);
      }
      if (needNew) await setPin(v.next);
      else if (mode === 'disable') await clearPin();
      done();
    } finally {
      setBusy(false);
    }
  };

  return (
    <form
      className={styles.form}
      onSubmit={(e) => {
        e.preventDefault();
        void submit();
      }}>
      {mode === 'setup' ? (
        <Text tone="muted" as="p">
          {t('privacy.about')}
        </Text>
      ) : null}
      <div className={styles.pins} data-shake={shakes ? shakes % 2 : undefined}>
        {needCurrent ? <PinField label={t(mode === 'change' ? 'privacy.current' : 'privacy.pin')} value={v.current} onChange={set('current')} error={error} autoFocus /> : null}
        {needNew ? (
          <>
            <PinField label={t('privacy.new')} value={v.next} onChange={set('next')} hint={t('privacy.digits')} autoFocus={!needCurrent} />
            <PinField label={t('privacy.again')} value={v.again} onChange={set('again')} error={mismatch ? t('privacy.mismatch') : undefined} />
          </>
        ) : null}
      </div>
      <div className={styles.actions}>
        {mode === 'unlock' ? <Button label={t('privacy.forgot.link')} onClick={forgot} /> : <span />}
        <Button kind={mode === 'disable' ? 'danger' : 'primary'} type="submit" label={t(`privacy.${mode}.action`)} disabled={!valid} loading={busy} />
      </div>
    </form>
  );
}

function PinField({ label, value, onChange, error, hint, autoFocus }: { label: string; value: string; onChange: (v: string) => void; error?: string; hint?: string; autoFocus?: boolean }) {
  return (
    <Field
      label={label}
      type="password"
      inputMode="numeric"
      pattern="[0-9]*"
      autoComplete="off"
      maxLength={6}
      value={value}
      onChangeText={onChange}
      error={error}
      hint={hint}
      autoFocus={autoFocus}
      className={styles.pin}
    />
  );
}

const WAIT_MS = 30_000;

/** Nobody can recover a forgotten PIN (there are no accounts), so reset is allowed after a short wait and a confirmation. */
function Forgot({ back, reset }: { back: () => void; reset: () => void }) {
  const t = useT();
  const [end] = useState(() => Date.now() + WAIT_MS);
  const [left, setLeft] = useState(Math.ceil(WAIT_MS / 1000));
  useEffect(() => {
    const id = setInterval(() => setLeft(Math.max(0, Math.ceil((end - Date.now()) / 1000))), 500);
    return () => clearInterval(id);
  }, [end]);
  const go = async () => {
    if (!(await confirm({ title: t('privacy.forgot.confirmTitle'), body: t('privacy.forgot.confirmBody'), confirmLabel: t('privacy.forgot.reset'), danger: true }))) return;
    await clearPin();
    reset();
  };
  return (
    <div className={styles.form}>
      <Text tone="muted" as="p">
        {t('privacy.forgot.body')}
      </Text>
      <div className={styles.actions}>
        <Button label={t('privacy.forgot.back')} onClick={back} />
        <Button kind="danger" label={left ? t('privacy.forgot.wait', { seconds: left }) : t('privacy.forgot.reset')} disabled={left > 0} onClick={() => void go()} />
      </div>
    </div>
  );
}
