/**
 * Setting many saved words back to Unknown at once, all of a language's or those in one book (Settings, Data): how many
 * words it would change, for the question asked first, and the change itself, with an Undo here and in Recent changes.
 */
import { UNKNOWN, type Book, type WordLevel } from '../types';
import { forgetChange, recordChange, rowLevels } from '../vocab/changes';
import { undoSet, vocabulary } from '../vocab/vocabulary';
import { changedWords } from '../vocab/word-count';
import { titleOf } from './book-titles';
import { formatCount } from './format';
import { showUndo } from './state';

/** The words of one language to set back to Unknown: all of them, or those that are in `book`. */
export interface WordsToForget {
  language: string;
  /** The book and its words by key; none for every saved word of the language. */
  inBook?: { book: Book; words: ReadonlyMap<string, number> };
}

/** The row in Settings at which the change and its Undo are said: the open book's, or a language's. */
export function forgetRow(language: string, inBook: boolean): { place: 'data'; key: string } {
  return { place: 'data', key: inBook ? 'forget:book' : `forget:${language}` };
}

const wordsText = (n: number): string => `${formatCount(n)} ${n === 1 ? 'word' : 'words'}`;

/** A level is kept under the word's dictionary form, so a book's forms are looked up through it (promise F-056). */
function rowsToForget({ language, inBook }: WordsToForget): WordLevel[] {
  const marked = vocabulary.saved(language).filter((row) => row.level !== UNKNOWN);
  if (!inBook) return marked;
  const keys = new Set(Array.from(inBook.words.keys(), (word) => vocabulary.levelWord(language, word)));
  return marked.filter((row) => keys.has(row.word));
}

/** How many words would change: each once, names left out, as the message after it counts them (docs/numbers.md, rule 8). */
export function countToForget(what: WordsToForget): number {
  return changedWords(what.language, rowsToForget(what)).length;
}

/** Set them back to Unknown. The message offers Undo, and Recent changes does for 30 days (story KW4). */
export async function forgetWords(what: WordsToForget): Promise<void> {
  const { language, inBook } = what;
  const count = countToForget(what);
  const previous = await vocabulary.set(language, rowsToForget(what).map(({ word }) => ({ word, level: UNKNOWN })));
  if (previous.length === 0) return;
  const cause = { kind: 'forget' as const, count, ...(inBook && { book: titleOf(inBook.book) }) };
  const recorded = recordChange(language, cause, previous, rowLevels(vocabulary.saved(language)));
  const undo = undoSet(vocabulary, language, previous);
  showUndo(`${wordsText(count)}${inBook ? ' in this book' : ''} ${count === 1 ? 'was' : 'were'} set back to Unknown.`, async () => {
    const back = await undo();
    const id = await recorded;
    if (id) await forgetChange(id);
    return back;
  }, forgetRow(language, inBook !== undefined));
}
