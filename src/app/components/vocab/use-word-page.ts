/** What a word's or a phrase's page needs besides the word: the book its sentences come from, its family, the words met. */
import { useMemo } from 'preact/hooks';
import type { Book } from '../../../types';
import { spellingKeyOf } from '../../../text/word-key';
import type { WordGroup } from '../../../vocab/groups';
import { vocabulary } from '../../../vocab/vocabulary';
import { reader } from '../../book-reader';
import { bookReading } from '../../book-reading';
import { chapterNamer } from '../../chapter-names';
import { measuredChapters } from '../../chapter-place';
import { openStory } from '../../story-range';
import { useFamiliesLoad } from './FamilyTree';
import { openInBook, type Place } from './open-in-book';
import { useShelfBook } from './use-shelf-book';

interface WordPageSource {
  open: boolean;
  book: Book | null;
  lang: string;
  /** The word whose page is open, or null. */
  entry: string | null;
  allGroups: readonly WordGroup[];
  bookWords: ReadonlyMap<string, unknown> | null;
  lemmas: ReadonlyMap<string, string | null>;
}

export type WordPageData = ReturnType<typeof useWordPage>;

export function useWordPage({ open, book, lang, entry, allGroups, bookWords, lemmas }: WordPageSource) {
  /** The row of a word as a link or the dictionary writes it (Schwester): its level is saved under its key. */
  const groupOf = (word: string): WordGroup => {
    const key = spellingKeyOf(word, lang);
    const listed = allGroups.find((group) => group.key === key);
    return listed ?? { key, words: [{ word: key, level: vocabulary.level(lang, key) }], ...(key !== word && { asWritten: word }) };
  };
  const entryGroup = entry === null ? null : groupOf(entry);
  // Where the reader is, for the Family tab: read once for each word's page, not at each render of the list.
  const position = useMemo(() => (book && entry !== null ? reader.position() : null), [book, entry]);
  const families = useFamiliesLoad(lang);
  // The words the reader has met: those of the open book (by the forms they show too), and every saved word.
  const met = useMemo(() => {
    const seen = new Set<string>();
    for (const word of bookWords?.keys() ?? []) {
      seen.add(word);
      seen.add(vocabulary.levelWord(lang, word));
      const lemma = lemmas.get(word);
      if (lemma) seen.add(lemma);
    }
    return seen;
  }, [bookWords, lemmas, lang]);
  const isMet = (word: string) => met.has(word) || vocabulary.level(lang, word) !== 0;
  // Each day's heading in Recent names the chapters read in the open book that day (VT3).
  const lengths = reader.sectionLengths.value;
  const story = openStory.value;
  const chapterOf = useMemo(() => (book ? chapterNamer(book.toc, measuredChapters(book.toc, lengths, story)) : null), [book, lengths, story]);
  // With no book open (Vocabulary from the start page), a word's page finds its sentences in the book of this language
  // opened last on this device (R21, hana-11, priya-17); Open in book opens it.
  const shelfRead = useShelfBook(open && !book && entryGroup !== null, lang);
  const wordBook = book ?? shelfRead?.book ?? null;
  // A book not open is numbered by the chapters kept with its reading record when it was last open and measured.
  const keptChapters = shelfRead ? (bookReading.value[shelfRead.entry.id]?.chapters ?? null) : null;
  const wordChapterOf = useMemo(() => (book ? chapterOf : wordBook ? chapterNamer(wordBook.toc, keptChapters) : null), [book, chapterOf, wordBook, keptChapters]);
  /** "Open in book" (vocab/open-in-book.ts). With no book open, the chapter is named from the book of the sentences. */
  function readThere(occurrence: Place): void {
    openInBook(occurrence, book, shelfRead, book ? chapterOf : wordChapterOf);
  }

  return { entryGroup, position, families, isMet, groupOf, chapterOf, wordBook, wordChapterOf, findingBook: !book && shelfRead?.reading === true, readThere };
}
