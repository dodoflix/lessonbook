import { useMemo } from 'react';
import { View } from 'react-native';

import { currencySymbol } from '@/domain/money';
import { LANGUAGES, type Language, localeTag, useLanguage, useT } from '@/i18n';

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

/** Names for the listed currencies: Hermes has no Intl.DisplayNames, so this is what iOS/Android show and search ("dolar", "lira", "euro" work everywhere). */
const NAMES: Record<string, Record<Language, string>> = {
  USD: { en: 'US Dollar', tr: 'ABD Doları' },
  EUR: { en: 'Euro', tr: 'Euro' },
  GBP: { en: 'British Pound', tr: 'İngiliz Sterlini' },
  TRY: { en: 'Turkish Lira', tr: 'Türk Lirası' },
  CAD: { en: 'Canadian Dollar', tr: 'Kanada Doları' },
  AUD: { en: 'Australian Dollar', tr: 'Avustralya Doları' },
  NZD: { en: 'New Zealand Dollar', tr: 'Yeni Zelanda Doları' },
  CHF: { en: 'Swiss Franc', tr: 'İsviçre Frangı' },
  JPY: { en: 'Japanese Yen', tr: 'Japon Yeni' },
  CNY: { en: 'Chinese Yuan', tr: 'Çin Yuanı' },
  INR: { en: 'Indian Rupee', tr: 'Hindistan Rupisi' },
  BRL: { en: 'Brazilian Real', tr: 'Brezilya Reali' },
  MXN: { en: 'Mexican Peso', tr: 'Meksika Pesosu' },
  ZAR: { en: 'South African Rand', tr: 'Güney Afrika Randı' },
  SEK: { en: 'Swedish Krona', tr: 'İsveç Kronu' },
  NOK: { en: 'Norwegian Krone', tr: 'Norveç Kronu' },
  DKK: { en: 'Danish Krone', tr: 'Danimarka Kronu' },
  PLN: { en: 'Polish Zloty', tr: 'Polonya Zlotisi' },
  CZK: { en: 'Czech Koruna', tr: 'Çek Cumhuriyeti Korunası' },
  HUF: { en: 'Hungarian Forint', tr: 'Macar Forinti' },
  RON: { en: 'Romanian Leu', tr: 'Romanya Leyi' },
  AED: { en: 'UAE Dirham', tr: 'BAE Dirhemi' },
  SAR: { en: 'Saudi Riyal', tr: 'Suudi Arabistan Riyali' },
  EGP: { en: 'Egyptian Pound', tr: 'Mısır Lirası' },
  SGD: { en: 'Singapore Dollar', tr: 'Singapur Doları' },
  KRW: { en: 'South Korean Won', tr: 'Güney Kore Wonu' },
};

const displayNames = (tag: string) => (typeof Intl.DisplayNames === 'function' ? new Intl.DisplayNames(tag, { type: 'currency' }) : null);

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
    const names = displayNames(localeTag());
    const everyName = LANGUAGES.map((l) => displayNames(l.defaultTag));
    const option = (code: string) => ({
      value: code,
      label: code,
      subtitle: names?.of(code) ?? NAMES[code]?.[lang],
      keywords: [...everyName.map((n) => n?.of(code)), ...Object.values(NAMES[code] ?? {})].join(' '),
      leading: (
        <Mark
          symbol={currencySymbol(code)}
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
