/**
 * The words that go with a book whose language the reader corrected (red team 21 Dec 2026, F3). Settled by reader and
 * expert interviews (22 Dec): HiLight asks first, under "This book is in" in Settings, and a move can be undone until
 * the reader leaves Settings. The rules for which words go are in book-words-plan.ts.
 */
import { signal } from '@preact/signals';
import { notes } from '../notes/notes';
import { phraseStore, type SavedPhrase } from '../phrases/store';
import { undoSet, vocabulary, type DatedWordLevel } from '../vocab/vocabulary';
import { planBookWords, type BookWordsPlan } from './book-words-plan';
import { sittings, unnoted } from './diary';

export interface BookWordsQuestion extends BookWordsPlan {
  book: string;
  from: string;
  to: string;
}

/** The question asked after the reader corrected the language of the open book, until they answer it. */
export const bookWordsQuestion = signal<BookWordsQuestion | null>(null);

/** What was done, said where the question was; with `undo` while the move can still be undone. */
export const bookWordsAnswer = signal<{ said: string; undo?: () => Promise<void> } | null>(null);

/** The reader corrected the language of the open book from `from` to `to`: ask about the words they marked in it. */
export async function askAboutBookWords(book: string, from: string, to: string): Promise<void> {
  bookWordsAnswer.value = null;
  // Corrected back before answering: the question is gone, nothing having moved.
  const asked = bookWordsQuestion.peek();
  if (asked && asked.book === book && asked.from === to) return void (bookWordsQuestion.value = null);
  await Promise.all([vocabulary.load(from), vocabulary.load(to), phraseStore.load(from)]);
  const plan = planBookWords({
    sittings: sittings.peek(),
    book,
    from,
    levelFrom: (word) => vocabulary.level(from, word),
    levelTo: (word) => vocabulary.level(to, word),
    hasPhrase: (id) => phraseStore.get(from, id) !== undefined,
  });
  if (plan) plan.words = [...new Set(plan.words.map((word) => vocabulary.levelWord(from, word)))];
  bookWordsQuestion.value = plan && { ...plan, book, from, to };
}

/** Keep the words where they are: the question goes, and the reader is told where to find them. */
export function keepBookWords(where: string): void {
  const asked = bookWordsQuestion.peek();
  if (!asked) return;
  bookWordsQuestion.value = null;
  const one = asked.words.length + asked.phrases.length === 1;
  const which = one ? (asked.words.length === 1 ? 'The word is' : 'The phrase is') : `The ${countOf(asked)} are`;
  bookWordsAnswer.value = { said: `${which} still in your ${where} words.` };
}

/** Move the words and phrases marked in the book to its new language, as book-words-plan.ts says. */
export async function moveBookWords(toName: string, fromName: string): Promise<void> {
  const asked = bookWordsQuestion.peek();
  if (!asked) return;
  bookWordsQuestion.value = null;
  bookWordsAnswer.value = { said: `Moving ${countOf(asked)} to ${toName}…` };
  try {
    const undo = await move(asked);
    const kept = asked.shared.length;
    const said = `Moved ${countOf(asked)} to ${toName}${kept > 0 ? ` and kept ${kept} in ${fromName} too` : ''}.`;
    bookWordsAnswer.value = {
      said,
      undo: async () => {
        bookWordsAnswer.value = { said: `Moving the ${countOf(asked)} back to ${fromName}…` };
        await undo();
        bookWordsAnswer.value = { said: `Moved the ${countOf(asked)} back to ${fromName}.` };
      },
    };
  } catch (error) {
    console.error('[hilight] could not move the words of the book:', error);
    bookWordsAnswer.value = { said: 'HiLight could not move the words. Nothing has changed, so you can try again.' };
  }
}

/** The move once Settings is left: it can no longer be undone. */
export function forgetBookWordsAnswer(): void {
  bookWordsAnswer.value = null;
}

/** "3 words", "1 word", "3 words and 1 phrase", "1 phrase". */
export function countOf({ words, phrases }: Pick<BookWordsPlan, 'words' | 'phrases'>): string {
  const parts = [];
  if (words.length > 0) parts.push(`${words.length} ${words.length === 1 ? 'word' : 'words'}`);
  if (phrases.length > 0) parts.push(`${phrases.length} ${phrases.length === 1 ? 'phrase' : 'phrases'}`);
  return parts.join(' and ');
}

/** Do the move; returns what puts everything back as it was. A move that fails part way is put back at once. */
async function move({ from, to, words, phrases, shared, there }: BookWordsQuestion): Promise<() => Promise<void>> {
  const copied = new Set(shared);
  const kept = new Set(there);
  // Each step done, with what undoes it: undone last first.
  const done: (() => Promise<unknown>)[] = [];
  const undoAll = async () => {
    for (const step of done.reverse()) await step();
  };
  try {
    await Promise.all([notes.load(from), notes.load(to), phraseStore.load(to)]);
    const added: DatedWordLevel[] = words.filter((word) => !kept.has(word)).map((word) => ({ word, level: vocabulary.level(from, word), changed: vocabulary.changedAt(from, word) }));
    const undoTo = undoSet(vocabulary, to, await unnoted(() => vocabulary.set(to, added, { exact: true, dated: true })));
    done.push(() => unnoted(undoTo));
    for (const word of words) {
      const note = notes.get(from, word);
      if (!note || notes.get(to, word)) continue;
      await notes.set(to, word, note);
      done.push(() => notes.set(to, word, ''));
    }
    const leaving = words.filter((word) => !copied.has(word));
    const undoFrom = undoSet(vocabulary, from, await unnoted(() => vocabulary.set(from, leaving.map((word) => ({ word, level: 0 })))));
    done.push(() => unnoted(undoFrom));
    for (const word of leaving) {
      const note = notes.get(from, word);
      if (!note) continue;
      await notes.set(from, word, '');
      done.push(() => notes.set(from, word, note));
    }
    for (const id of phrases) {
      const row: SavedPhrase | undefined = phraseStore.get(from, id);
      if (!row || phraseStore.get(to, id)) continue;
      await phraseStore.put({ ...row, language: to });
      done.push(() => phraseStore.remove(to, id));
      await phraseStore.remove(from, id);
      done.push(() => phraseStore.put(row));
    }
  } catch (error) {
    await undoAll();
    throw error;
  }
  return undoAll;
}
