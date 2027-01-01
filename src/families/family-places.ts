/**
 * Where the reader stands with each word of a family, and the order the words are shown in: those the reader has read
 * first, then those that come later in the book, then those that are not in it (Ane, 29 Dec 2026, on 西区 in a novel
 * full of words with 区: "it's weird that the word family page is not focusing on them"). Any word of the whole book
 * used to count as met, so a word from a chapter not read yet stood beside one just read, and the most common words of
 * the language came first.
 */
import type { BookRead } from '../vocab/book-read';
import { isAffix, type Family, type FamilyData, type Relative } from './families';

/**
 * - read:      on a page the reader has read, or given a level (in this book or while reading another);
 * - later:     only further on in the open book;
 * - elsewhere: not in the open book, and without a level.
 */
export type WhereRead = 'read' | 'later' | 'elsewhere';

/**
 * A Chinese or Japanese family with the book's own words that are written with its character. The family file has only
 * the 30 most used words of each character, and lacked 东区 and 老城区 in a book about a city's districts. In the other
 * languages the same letters do not make a word one of the family (Spanish hacha, "axe", is no word of hacer), so there
 * only the file says which words are.
 */
export function withBookWords(family: Family, data: FamilyData, bookWords: Iterable<string>): Family {
  if (family.kind !== 'characters') return family;
  const known = new Set([family.centre.word, ...family.relatives.map((relative) => relative.word)]);
  const added = [...bookWords].filter((word) => word.length > 1 && word.includes(family.key) && !known.has(word));
  return { ...family, relatives: [...family.relatives, ...added.map((word) => ({ word, ...data.words[word] }))] };
}

/** A word's first place in the book: the first on a page read, else the first of all. `share` is how much of the section is before it. */
export interface FirstPlace {
  section: number;
  share: number;
  isRead: boolean;
}

/** Which words of the book stand for a word of the family: itself and its other forms, by word key. */
export type FormsOf = (word: string) => Iterable<string>;

/** The first place of each of `words` that the book has. Words read as names there are left out. */
export function firstPlaces(book: BookRead, words: readonly string[], formsOf: FormsOf, isRead: (section: number, share: number) => boolean): Map<string, FirstPlace> {
  // One printed form can stand for two words of a family: hecho is a word of its own and a form of hacer.
  const wordsOfForm = new Map<string, string[]>();
  for (const word of new Set(words)) for (const form of new Set(formsOf(word))) wordsOfForm.set(form, [...(wordsOfForm.get(form) ?? []), word]);
  const chosen = book.chosen(wordsOfForm.keys());
  const found = new Map<string, FirstPlace>();
  book.sections.forEach((read, section) => {
    for (const { textStart, places } of read.blocksHolding(chosen)) {
      for (const place of places) {
        if (place.isName) continue;
        const share = (textStart + place.start) / read.length;
        const here = { section, share, isRead: isRead(section, share) };
        for (const word of wordsOfForm.get(place.word)!) {
          const first = found.get(word);
          if (!first || (here.isRead && !first.isRead)) found.set(word, here);
        }
      }
    }
  });
  return found;
}

export function whereRead(place: FirstPlace | undefined, hasLevel: boolean): WhereRead {
  if (hasLevel || place?.isRead) return 'read';
  return place ? 'later' : 'elsewhere';
}

/**
 * The family's words by where the reader stands with them, each group in the order it is shown: first those that end with
 * what the family shares, which name a kind of it (西区, 山区: districts), before those that begin with it (区别,
 * "difference"); then as they come in the book, and those it does not have in the file's order, most common first.
 */
export function familyGroups({ relatives, shared, key }: Pick<Family, 'relatives' | 'shared' | 'key'>, placeOf: (word: string) => FirstPlace | undefined, hasLevel: (word: string) => boolean): Record<WhereRead, Relative[]> {
  const isKind = (word: string) => shared !== null && !isAffix(key) && word.endsWith(shared);
  const ranked = relatives.map((relative) => {
    const place = placeOf(relative.word);
    return { relative, where: whereRead(place, hasLevel(relative.word)), rank: [Number(!isKind(relative.word)), place?.section ?? Infinity, place?.share ?? 0] };
  });
  ranked.sort((a, b) => firstDifference(a.rank, b.rank));
  const wordsOf = (where: WhereRead) => ranked.filter((one) => one.where === where).map(({ relative }) => relative);
  return { read: wordsOf('read'), later: wordsOf('later'), elsewhere: wordsOf('elsewhere') };
}

/** Below 0 when `a` comes first: by the first number in which the two differ. */
function firstDifference(a: readonly number[], b: readonly number[]): number {
  const at = a.findIndex((value, i) => value !== b[i]);
  return at < 0 ? 0 : a[at]! - b[at]!;
}
