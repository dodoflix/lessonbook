import styles from './Toggle.module.css';

/** Boolean setting: a native checkbox styled as a switch, with its label. Use instead of a chip for on/off. */
export function Toggle({ label, value, onChange, disabled }: { label: string; value: boolean; onChange: (v: boolean) => void; disabled?: boolean }) {
  return (
    <label className={styles.toggle}>
      <span className={styles.label}>{label}</span>
      <input type="checkbox" role="switch" className={styles.switch} checked={value} disabled={disabled} onChange={(e) => onChange(e.target.checked)} />
    </label>
  );
}
