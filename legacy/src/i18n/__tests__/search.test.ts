import { setLanguage } from '..';
import { compareNames, fold, matchesSearch } from '../search';

describe('matchesSearch', () => {
  it('ignores case and Turkish diacritics in both directions', () => {
    expect(matchesSearch('Şule Yılmaz', 'sule')).toBe(true);
    expect(matchesSearch('Sule', 'ŞULE')).toBe(true);
    expect(matchesSearch('Irmak', 'ırmak')).toBe(true);
    expect(matchesSearch('İrem Kaya', 'IREM')).toBe(true);
    expect(matchesSearch('Ödev ve çalışma', 'odev calisma')).toBe(false); // words must be contiguous
    expect(matchesSearch('Ödev ve çalışma', 'çalis')).toBe(true);
  });

  it('matches everything for a blank query and nothing for a stranger', () => {
    expect(matchesSearch('Anything', '  ')).toBe(true);
    expect(matchesSearch('Oliver', 'zeynep')).toBe(false);
  });

  it('folds İ and ı to i', () => {
    expect(fold('İI ıi')).toBe('ii ii');
  });
});

describe('compareNames', () => {
  it('sorts Turkish names in dictionary order', () => {
    setLanguage('tr');
    expect(['Zeynep', 'Şule', 'Çağla', 'Cem', 'Ömer', 'Oya'].sort(compareNames)).toEqual(['Cem', 'Çağla', 'Oya', 'Ömer', 'Şule', 'Zeynep']);
    setLanguage('en');
  });
});
