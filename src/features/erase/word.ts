/** The word typed to confirm an erase, compared the way people type it: any case, and the Turkish dotted/dotless i all count as one letter. */
const fold = (s: string, locale: string) => s.trim().toLocaleLowerCase(locale).replace(/\u0307/g, '').replace(/ı/g, 'i');

export const matchesWord = (typed: string, word: string, locale: string) => typed.trim() !== '' && fold(typed, locale) === fold(word, locale);
