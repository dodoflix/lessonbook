import { useMemo } from 'react';
import { View } from 'react-native';

import { LANGUAGES, localeTag, useLanguage, useT } from '@/i18n';

import { Select, type SelectSection } from './Select';
import { Text } from './kit';
import { useTheme } from './theme';

export const CURRENCIES = [
  'USD',
  'EUR',
  'GBP',
  'TRY',
  'CAD',
  'AUD',
  'NZD',
  'CHF',
  'JPY',
  'CNY',
  'INR',
  'BRL',
  'MXN',
  'ZAR',
  'SEK',
  'NOK',
  'DKK',
  'PLN',
  'CZK',
  'HUF',
  'RON',
  'AED',
  'SAR',
  'EGP',
  'SGD',
  'KRW',
];

function Mark({ symbol }: { symbol: string }) {
  const { c } = useTheme();
  return (
    <View
      style={{
        width: 36,
        height: 36,
        borderRadius: 18,
        backgroundColor: c.accentSoft,
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      <Text variant="label" color={c.accent} style={{ fontSize: symbol.length > 2 ? 11 : 16 }}>
        {symbol}
      </Text>
    </View>
  );
}

/** Currency options: code, localized name (searchable in either language) and symbol. A saved code outside the list stays selectable. */
export function useCurrencySections(current: string): SelectSection[] {
  const lang = useLanguage();
  return useMemo(() => {
    const tag = localeTag();
    const names = new Intl.DisplayNames(tag, { type: 'currency' });
    const everyName = LANGUAGES.map((l) => new Intl.DisplayNames(l.defaultTag, { type: 'currency' }));
    const option = (code: string) => ({
      value: code,
      label: code,
      subtitle: names.of(code) ?? code,
      keywords: everyName.map((n) => n.of(code)).join(' '),
      leading: (
        <Mark
          symbol={
            new Intl.NumberFormat(tag, {
              style: 'currency',
              currency: code,
              currencyDisplay: 'narrowSymbol',
            })
              .formatToParts(0)
              .find((p) => p.type === 'currency')?.value ?? code
          }
        />
      ),
    });
    return [
      {
        options: (CURRENCIES.includes(current) ? CURRENCIES : [current, ...CURRENCIES]).map(option),
      },
    ];
    // `lang` re-localizes names and symbols; keywords hold every language's name so "dolar" and "dollar" both match.
  }, [lang, current]);
}

export function CurrencySelect({ value, onChange }: { value: string; onChange: (code: string) => void }) {
  const t = useT();
  return <Select label={t('onboarding.profile.currency')} sections={useCurrencySections(value)} value={value} onChange={onChange} />;
}
