import { localeTag } from './index';

/** Case/diacritic-insensitive key: "irmak" finds "Irmak", "ırmak" and "İrmak"; "sule" finds "Şule". */
export const fold = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/ı/g, 'i');

/** True when `text` contains `query` ignoring case and diacritics; an empty query matches everything. */
export function matchesSearch(text: string, query: string): boolean {
  const needle = fold(query.trim());
  return !needle || fold(text).includes(needle);
}

/** Sort comparator for names in the active language (Turkish puts Ç, Ö, Ş, Ü after C, O, S, U; İ and ı sort correctly). */
export const compareNames = (a: string, b: string) => a.localeCompare(b, localeTag());
