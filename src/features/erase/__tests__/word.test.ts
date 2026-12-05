import { matchesWord } from '../word';

test('any case matches, surrounding spaces are ignored, other words do not', () => {
  expect(matchesWord('delete', 'DELETE', 'en-US')).toBe(true);
  expect(matchesWord('  Delete ', 'DELETE', 'en-US')).toBe(true);
  expect(matchesWord('delet', 'DELETE', 'en-US')).toBe(false);
  expect(matchesWord('DELETED', 'DELETE', 'en-US')).toBe(false);
  expect(matchesWord('', 'DELETE', 'en-US')).toBe(false);
  expect(matchesWord('   ', '', 'en-US')).toBe(false);
});

test('Turkish: dotted İ and dotless ı both count, whatever the keyboard or the device locale', () => {
  for (const locale of ['tr-TR', 'en-US']) {
    for (const typed of ['SİL', 'sil', 'Sil', 'SIL', 'sıl', 'SıL', 'siL', 'sİl']) expect(matchesWord(typed, 'SİL', locale), `${typed} in ${locale}`).toBe(true);
  }
  expect(matchesWord('sol', 'SİL', 'tr-TR')).toBe(false);
  expect(matchesWord('sill', 'SİL', 'tr-TR')).toBe(false);
});
