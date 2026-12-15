/**
 * The order of the start page's "I am learning" menu (R23 nina-1): the reader's own languages first, the one used
 * last at the top, then every other language in the app's order, after a band. A reader of three languages found
 * Norwegian 19th of 21, past Thai and Turkish, several times a day. A language is the reader's own when a book on the
 * shelf is in it, words are saved in it, or it is the one chosen now.
 */
export interface LanguageUse {
  /** The shelf's books: their language and when each was last opened. */
  books: readonly { language: string; openedAt: number }[];
  /** Languages with saved words on this device. */
  withWords: ReadonlySet<string>;
  /** The language chosen now, and when the reader last chose one under "I am learning" (0 when never). */
  current: string;
  chosenAt: number;
}

export interface OrderedLanguage {
  code: string;
  name: string;
  /** 0 for the reader's own languages, 1 for the rest. */
  group: number;
}

export function orderLanguages(languages: readonly { code: string; name: string }[], use: LanguageUse): OrderedLanguage[] {
  const lastUsed = new Map<string, number>();
  const used = (code: string, at: number) => lastUsed.set(code, Math.max(lastUsed.get(code) ?? 0, at));
  for (const book of use.books) used(book.language, book.openedAt);
  for (const code of use.withWords) used(code, 0);
  used(use.current, use.chosenAt);
  const known = new Set(languages.map((l) => l.code));
  const own = languages
    .filter((l) => lastUsed.has(l.code) && known.has(l.code))
    // The one used last first; the current one before another of the same time; then the app's order (a stable sort).
    .sort((a, b) => lastUsed.get(b.code)! - lastUsed.get(a.code)! || Number(b.code === use.current) - Number(a.code === use.current));
  const rest = languages.filter((l) => !lastUsed.has(l.code));
  return [...own.map((l) => ({ ...l, group: 0 })), ...rest.map((l) => ({ ...l, group: 1 }))];
}
