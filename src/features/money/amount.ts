import { localeTag } from '@/i18n';

/** Cents as an editable amount in the active language's decimal mark ("30.5" en, "30,5" tr): whole amounts have no decimals, no grouping. Round-trips through `parseMoney`. */
export const typedAmount = (cents: number) =>
  (cents / 100).toLocaleString(localeTag(), { useGrouping: false, minimumFractionDigits: cents % 100 ? 2 : 0, maximumFractionDigits: 2 });
