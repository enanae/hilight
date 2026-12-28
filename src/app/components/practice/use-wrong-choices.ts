import { useRef } from 'preact/hooks';
import { cachedEntry, peekDefinition, sourceOf } from '../../../dictionary/definition-memory';
import { shortMeaning } from '../../../practice/choices';
import { listedPhraseOptions } from '../../../practice/listed-phrases';
import { entryClass, type ClassedOption } from '../../../practice/word-class';

/** How many other saved words' cached meanings are read as wrong choices for Recognise: a fresh sample of the whole saved list each session (FS11). */
const POOL_WORDS = 80;

/**
 * How many of the open book's own words are read from this device's dictionary cache as more wrong choices: a new
 * reader with only a few saved words of a kind still gets Recognise, from words the book has and the dictionary
 * gave while reading (fetch-ahead caches the words on the pages read).
 */
const BOOK_POOL_WORDS = 200;

/** How many of the language's listed phrases, and of its grammar patterns, are drawn as wrong choices each session. */
const LISTED_OF_A_KIND = 60;

export interface WrongChoices {
  /** The meanings read so far, each with its word class. */
  options(): readonly ClassedOption[];
  /** Those of the language's listed phrases and grammar patterns: for a reader who has too few of the kind. */
  listed(): readonly ClassedOption[];
  /** Whether more are still being read from this device: a Recognise card short of choices waits for them. */
  reading(): boolean;
  /** Read a new pool for a session of `words`: from the other saved words, the open book's, and the language's listed phrases. */
  read(words: readonly string[], savedWords: readonly string[]): void;
}

/**
 * The wrong choices of a session's Recognise cards: definitions kept on this device of words that are not in the
 * session, and those of the language's listed phrases. Once all are read, `redraw` draws a card that waits for them.
 */
export function useWrongChoices(lang: string, bookWordsFor: (language: string) => Promise<readonly string[]>, redraw: () => void): WrongChoices {
  const pool = useRef<ClassedOption[]>([]);
  const listed = useRef<ClassedOption[]>([]);
  const reads = useRef(0);

  function read(words: readonly string[], savedWords: readonly string[]): void {
    const others = shuffled(savedWords.filter((word) => !words.includes(word))).slice(0, POOL_WORDS);
    pool.current = [];
    reads.current = 0;
    readIntoPool(others);
    // The book's own words, the reader's saved ones apart, as more wrong choices of each kind (Ane, 10 Dec).
    const taken = new Set([...savedWords, ...words]);
    reads.current++;
    void Promise.resolve(bookWordsFor(lang))
      .then((book) => readIntoPool(shuffled(book.filter((word) => !taken.has(word))).slice(0, BOOK_POOL_WORDS)))
      .catch(() => {})
      .finally(readDone);
    reads.current++;
    void listedPhraseOptions(lang, LISTED_OF_A_KIND, shuffled)
      .then((options) => void (listed.current = options))
      .catch(() => {})
      .finally(readDone);
  }

  /** Each word's definition kept on this device, with its word class, into the pool of wrong choices. */
  function readIntoPool(words: readonly string[]): void {
    const { source: dictionary } = sourceOf(lang);
    for (const word of words) {
      const entry = peekDefinition(lang, word);
      const meaning = entry && shortMeaning(entry, lang);
      if (meaning) pool.current.push({ text: meaning, wordClass: entryClass(entry) });
      else if (!entry) {
        reads.current++;
        void cachedEntry(lang, word, dictionary)
          .then((cached) => {
            const found = cached && shortMeaning(cached, lang);
            if (found) pool.current.push({ text: found, wordClass: entryClass(cached) });
          })
          .catch(() => {})
          .finally(readDone);
      }
    }
  }

  /** One read into the pool done: once all are, a Recognise card waiting for its choices is drawn again. */
  function readDone(): void {
    reads.current = Math.max(0, reads.current - 1);
    if (reads.current === 0) redraw();
  }

  return { options: () => pool.current, listed: () => listed.current, reading: () => reads.current > 0, read };
}

/** A copy of `items` in a new random order. */
function shuffled<T>(items: readonly T[]): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j]!, copy[i]!];
  }
  return copy;
}
