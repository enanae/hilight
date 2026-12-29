/** What a word's or a phrase's page needs besides the word: the book its sentences come from, its family, the words met. */
import { useCallback, useMemo } from 'preact/hooks';
import { firstPlaces, type FirstPlace } from '../../../families/family-places';
import type { Book } from '../../../types';
import { spellingKeyOf, wordKeyOf } from '../../../text/word-key';
import type { BookRead } from '../../../vocab/book-read';
import type { WordGroup } from '../../../vocab/groups';
import { levelForms } from '../../../vocab/level-forms';
import { vocabulary } from '../../../vocab/vocabulary';
import { reader } from '../../book-reader';
import { bookReading } from '../../book-reading';
import { chapterNamer } from '../../chapter-names';
import { measuredChapters } from '../../chapter-place';
import { readUpToThisPage } from '../../pages-read';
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
  /** The open book's one read, or null while it is read. */
  read: BookRead | null;
  lemmas: ReadonlyMap<string, string | null>;
}

export type WordPageData = ReturnType<typeof useWordPage>;

export function useWordPage({ open, book, lang, entry, allGroups, read, lemmas }: WordPageSource) {
  /** The row of a word as a link or the dictionary writes it (Schwester): its level is saved under its key. */
  const groupOf = (word: string): WordGroup => {
    const key = spellingKeyOf(word, lang);
    const listed = allGroups.find((group) => group.key === key);
    return listed ?? { key, words: [{ word: key, level: vocabulary.level(lang, key) }], ...(key !== word && { asWritten: word }) };
  };
  // A family file writes a word as Wiktionary does (German Haus); the reader's words are kept by key (haus).
  const keyOf = (word: string) => wordKeyOf(word, lang);
  const entryGroup = entry === null ? null : groupOf(entry);
  // Where the reader is, for the Family tab: read once for each word's page, not at each render of the list.
  const position = useMemo(() => (book && entry !== null ? reader.position() : null), [book, entry]);
  const families = useFamiliesLoad(lang);
  // How far the reader has read, for the words of the Family tab: as the page on screen stood when the word's page opened.
  const isRead = useMemo(() => (book && entry !== null ? readUpToThisPage() : null), [book, entry]);
  /** Where the open book first has each of a family's words, in any of their forms. Nothing while it is read, or without a book. */
  const placesOf = useCallback(
    (words: readonly string[]): ((word: string) => FirstPlace | undefined) => {
      if (!read || !isRead) return () => undefined;
      const formsByLemma = new Map<string | null, string[]>();
      for (const [form, lemma] of lemmas) formsByLemma.set(lemma, [...(formsByLemma.get(lemma) ?? []), form]);
      const places = firstPlaces(read, words.map(keyOf), (word) => [word, ...levelForms.formsOf(lang, word), ...(formsByLemma.get(word) ?? [])], isRead);
      return (word) => places.get(keyOf(word));
    },
    // Not `lemmas`: a word marked on the Family page has its dictionary form fetched, and its circle would move.
    [read, isRead, lang],
  );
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
    openInBook(occurrence, book, shelfRead);
  }

  return { entryGroup, position, families, bookWords: read?.words ?? null, placesOf, groupOf, chapterOf, wordBook, wordChapterOf, findingBook: !book && shelfRead?.reading === true, readThere };
}
