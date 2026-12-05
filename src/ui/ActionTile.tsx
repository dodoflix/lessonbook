import { Icon, type IconName } from './Icon';
import styles from './ActionTile.module.css';

/** Icon over a one-word label as an equal-width tile; `primary` is the filled accent one and a little wider; `danger` tints it red. A `disabled` tile says why in `hint` (tooltip and description). Put them in `DetailHeader`'s `actions`. */
export function ActionTile({ icon, label, onClick, primary, danger, disabled, hint }: { icon: IconName; label: string; onClick: () => void; primary?: boolean; danger?: boolean; disabled?: boolean; hint?: string }) {
  return (
    <button type="button" className={[styles.tile, primary && styles.primary, danger && styles.danger].filter(Boolean).join(' ')} disabled={disabled} title={hint} aria-description={hint} onClick={onClick}>
      <Icon name={icon} size={22} />
      <span>{label}</span>
    </button>
  );
}
