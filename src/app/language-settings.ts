/** The language read and the language being learned, kept in localStorage. */
import { signal } from '@preact/signals';
import { keptSetting } from '../kept-setting';
import { readStored, writeStored } from '../storage';
import { guessLearningLanguage } from './languages';

const LEARNING_ASKED_KEY = 'hilight-learning-asked';

/** Each tab has its own book open, so its own language: another tab's never changes it. */
const OF_THIS_TAB = { write: (code: string) => code, followsTabs: false };

/** The language of the open book; vocabulary and lookups are per language. Change it with changeLanguage(). A new reader's is guessed. */
export const language = keptSetting<string>('hilight-lang', { ...OF_THIS_TAB, read: (stored) => stored ?? guessLearningLanguage(browserLanguages()) });
/**
 * The language the reader is learning: "I am learning" on the start page. Kept apart from the open book's language,
 * so that opening a book in another language does not change it (R16 T6, R17 F4). Set only with no book open
 * (changeLanguage); the start page goes back to it when the book is closed.
 */
export const learningLanguage = keptSetting<string>('hilight-learning', { ...OF_THIS_TAB, read: (stored) => stored ?? language.peek() });

/**
 * The language a book is read as when it doesn't say its language and its
 * script doesn't tell: the reader's choice under Fix, or (null) the language in use.
 */
export const DEFAULT_BOOK_LANGUAGE_KEY = 'hilight-default-lang';
export const defaultBookLanguage = keptSetting<string | null>(DEFAULT_BOOK_LANGUAGE_KEY, { read: (stored) => stored, write: (code) => code });

/**
 * Whether the reader has told the start screen which language they are
 * learning, or opened a book, which tells it too. A reader of a version
 * before the question who has opened a book (a place is kept for it) is not asked.
 */
export const learningAsked = signal(readStored(LEARNING_ASKED_KEY) !== null || readStored('hilight-book-positions') !== null); // BOOK_POSITIONS_KEY, remembered-places.ts

/** When the reader last picked the language they are learning on the start page (ms), or 0 when never. */
const LEARNING_CHOSEN_KEY = 'hilight-learning-chosen';
export const learningChosenAt = signal(Number(readStored(LEARNING_CHOSEN_KEY)) || 0);

/** The reader picked the language under "I am learning": it stays until they read a book again (R22 hana-3). */
export function chooseLearningLanguage(at = Date.now()): void {
  learningChosenAt.value = at;
  writeStored(LEARNING_CHOSEN_KEY, String(at));
}

export function markLearningAsked(): void {
  learningAsked.value = true;
  writeStored(LEARNING_ASKED_KEY, 'yes');
}

function browserLanguages(): readonly string[] {
  try {
    return navigator.languages?.length ? navigator.languages : [navigator.language];
  } catch {
    return [];
  }
}

