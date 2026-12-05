import { useEarningsLock } from '@/features/privacy/lock';
import { useLanguage } from '@/i18n';

import { formatDate, formatMonth, formatTime, relativeDay, weekdayName } from './dates';
import { formatDuration, formatMoney } from './money';

const formatters = { money: formatMoney, duration: formatDuration, date: formatDate, month: formatMonth, time: formatTime, relativeDay, weekday: weekdayName };
/** What an earnings amount shows while the PIN lock is on. */
export const MASK = '•••';

// One object per language and lock state: the React Compiler memoizes on argument identity, so a new
// identity on language switch or (un)lock is what makes cached formatted values refresh instantly.
const cache = new Map<string, typeof formatters>();

/** Locale-aware formatters for components: `const f = useFormat(); f.money(cents, currency)`. */
export function useFormat(): typeof formatters {
  const lang = useLanguage();
  const { locked } = useEarningsLock();
  const key = locked ? `${lang}:locked` : lang;
  let f = cache.get(key);
  if (!f) cache.set(key, (f = locked ? { ...formatters, money: () => MASK } : { ...formatters }));
  return f;
}
