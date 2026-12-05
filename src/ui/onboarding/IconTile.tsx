import { Icon, type IconName } from '../Icon';
import { identity } from '../identity';
import { Spinner } from '../Spinner';
import styles from './IconTile.module.css';

/** Rounded 56px tile with an icon in an identity hue (`tone` 0..7): the one place identity hues appear in choices. `busy` swaps the icon for a spinner. */
export function IconTile({ icon, tone, busy }: { icon: IconName; tone: number; busy?: boolean }) {
  return (
    <span className={styles.tile} style={identity(tone)}>
      {busy ? <Spinner size={26} /> : <Icon name={icon} size={28} />}
    </span>
  );
}
