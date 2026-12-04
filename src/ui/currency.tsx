import { useMemo } from 'react';

import { currencySymbol } from '@/domain/money';
import { LANGUAGES, localeTag, useLanguage, useT } from '@/i18n';

import styles from './currency.module.css';
import { Select, type SelectSection } from './Select';

export const CURRENCIES = ['USD', 'EUR', 'GBP', 'TRY', 'CAD', 'AUD', 'NZD', 'CHF', 'JPY', 'CNY', 'INR', 'BRL', 'MXN', 'ZAR', 'SEK', 'NOK', 'DKK', 'PLN', 'CZK', 'HUF', 'RON', 'AED', 'SAR', 'EGP', 'SGD', 'KRW'];

const names = (tag: string) => new Intl.DisplayNames(tag, { type: 'currency' });

function Mark({ symbol }: { symbol: string }) {
  return <span className={[styles.mark, symbol.length > 2 && styles.long].filter(Boolean).join(' ')}>{symbol}</span>;
}

/** Currency options: code, localized name and symbol. Searchable by every language's name ("dolar", "dollar"). A saved code outside the list stays selectable. */
export function useCurrencySections(current: string): SelectSection[] {
  const lang = useLanguage();
  return useMemo(() => {
    const own = names(localeTag());
    const every = LANGUAGES.map((l) => names(l.defaultTag));
    const option = (code: string) => ({
      value: code,
      label: code,
      subtitle: own.of(code),
      keywords: every.map((n) => n.of(code)).join(' '),
      leading: <Mark symbol={currencySymbol(code)} />,
    });
    return [{ options: (CURRENCIES.includes(current) ? CURRENCIES : [current, ...CURRENCIES]).map(option) }];
    // `lang` re-localizes names and symbols.
  }, [lang, current]);
}

export function CurrencySelect({ value, onChange }: { value: string; onChange: (code: string) => void }) {
  const t = useT();
  return <Select label={t('onboarding.profile.currency')} sections={useCurrencySections(value)} value={value} onChange={onChange} />;
}
