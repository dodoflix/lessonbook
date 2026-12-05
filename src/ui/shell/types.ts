import type { IconName } from '../Icon';
import type { SectionKey } from '../sections';

/** A top-level destination. `label` is already translated. `phone: false` keeps it out of the phone tab bar (Settings hides behind the header avatar). */
export interface NavItem {
  to: string;
  label: string;
  icon: IconName;
  section: SectionKey;
  phone?: boolean;
}

/** The "Log lesson" launcher: a real link to `to` that calls `onOpen` instead of navigating (it opens a sheet). */
export interface LogAction {
  to: string;
  label: string;
  onOpen: () => void;
}
