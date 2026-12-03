import { type Language, useLanguage } from '@/i18n';

import { formatDate, formatMonth, formatTime, relativeDay, weekdayName } from './dates';
import { formatDuration, formatMoney } from './money';

const formatters = { money: formatMoney, duration: formatDuration, date: formatDate, month: formatMonth, time: formatTime, relativeDay, weekday: weekdayName };
// One object per language: the React Compiler memoizes on argument identity, so a new
// identity on language switch is what makes cached formatted values refresh instantly.
const byLanguage = new Map<Language, typeof formatters>();

/** Locale-aware formatters for components: `const f = useFormat(); f.money(cents, currency)`. */
export function useFormat(): typeof formatters {
  const lang = useLanguage();
  let f = byLanguage.get(lang);
  if (!f) byLanguage.set(lang, (f = { ...formatters }));
  return f;
}
