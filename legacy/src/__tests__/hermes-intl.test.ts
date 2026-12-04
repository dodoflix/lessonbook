/**
 * Hermes (the iOS/Android JS engine) ships only part of Intl: no PluralRules, no DisplayNames, and
 * formatToParts is unreliable. Load the shared modules with those removed: they must not throw at
 * import time and must still pluralize, parse and format.
 */
const saved = {
  PluralRules: Intl.PluralRules,
  DisplayNames: Intl.DisplayNames,
  formatToParts: Intl.NumberFormat.prototype.formatToParts,
};

beforeAll(() => {
  // @ts-expect-error simulating Hermes
  delete Intl.PluralRules;
  // @ts-expect-error simulating Hermes
  delete Intl.DisplayNames;
  // @ts-expect-error simulating Hermes
  delete Intl.NumberFormat.prototype.formatToParts;
});

afterAll(() => {
  Object.assign(Intl, { PluralRules: saved.PluralRules, DisplayNames: saved.DisplayNames });
  Intl.NumberFormat.prototype.formatToParts = saved.formatToParts;
});

test('i18n, money and search work without PluralRules / DisplayNames / formatToParts', () => {
  jest.isolateModules(() => {
    const i18n = require('@/i18n') as typeof import('@/i18n');
    const money = require('@/domain/money') as typeof import('@/domain/money');
    const search = require('@/i18n/search') as typeof import('@/i18n/search');

    i18n.setLanguage('en');
    expect(i18n.t('money.lesson.n', { count: 1 })).not.toEqual(i18n.t('money.lesson.n', { count: 2 }));
    expect(money.parseMoney('1,500.50')).toBe(150050);

    i18n.setLanguage('tr');
    expect(money.parseMoney('1.500,50')).toBe(150050);
    expect(money.currencySymbol('TRY')).toBe('₺');
    expect(search.fold('İzmir Çağla')).toBe(search.fold('izmir cagla'));
    i18n.setLanguage('en');
  });
});
