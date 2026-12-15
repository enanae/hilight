/**
 * The message for a reader new to a language (study D2-B, the fallback to the question before page one): a reader with
 * almost no saved words in the language, on a book they know little of, who has looked up a few words, is told once
 * that so many underlined words is normal at the start. It is a notice in the page's one message place, with × only,
 * and goes with the reader's next step like every message (round A, MA9). A reader who already said "New to <language>" before page one
 * heard this there, and never gets it.
 */
import { computed, effect, signal } from '@preact/signals';
import { readStored, writeStored } from '../storage';
import { bookCoverage, knownShare } from '../vocab/coverage';
import { vocabulary } from '../vocab/vocabulary';
import { openBookWords } from './book-words';
import { pressWord } from './input-modality';
import { offPath } from './level-order';
import { actionToast, definition, language, languageName, levels, modal, panel, showNotice, toasts } from './state';
import { savedWordCount } from '../vocab/word-count';

/** The languages the slip was shown in, or whose reader said they were new before page one: it never comes there. */
export const BEGINNER_SLIP_KEY = 'hilight-beginner-slip-shown';
/** Fewer saved words than this in the language: a beginner. */
export const BEGINNER_BELOW = 10;
/** Different words looked up in this visit before the slip comes: it comes once the reader has met the page. */
export const LOOKUPS_BEFORE = 3;
/** Knowing less of the book than this share of its running words: most of the page is underlined. */
export const MOSTLY_NEW = 0.3;
/** How long the reader stays on the page, after the definition closes, before the slip comes. */
export const BACK_ON_THE_PAGE_MS = 600;

/** The words of the message, once it is shown: a tip steps aside while it is up. */
let shownSlip: { message: string; detail: string } | null = null;
/** The message is up: a tip steps aside for it, as it does for the line saying what was assumed. */
export const beginnerSlipShown = computed(() => shownSlip !== null && toasts.value.some((toast) => toast.kind === 'notice' && toast.message === shownSlip?.message));

export function beginnerSlipDoneIn(): string[] {
  try {
    const value: unknown = JSON.parse(readStored(BEGINNER_SLIP_KEY) ?? '[]');
    return Array.isArray(value) ? value.filter((v): v is string => typeof v === 'string') : [];
  } catch {
    return [];
  }
}

/** The slip never comes in this language (shown, or the reader said "New to" before page one). */
export function beginnerSlipDone(lang: string): void {
  const done = beginnerSlipDoneIn();
  if (!done.includes(lang)) writeStored(BEGINNER_SLIP_KEY, JSON.stringify([...done, lang]));
}

const NEW_TO_KEY = 'hilight-new-to';

/** The languages the reader said they were new to, before page one ("New to Spanish"). */
function newToLanguages(): string[] {
  try {
    const value: unknown = JSON.parse(readStored(NEW_TO_KEY) ?? '[]');
    return Array.isArray(value) ? value.filter((v): v is string => typeof v === 'string') : [];
  } catch {
    return [];
  }
}

/** The same, followed: a chapter end drawn before the answer takes it as soon as it is given. */
const newTo = signal(newToLanguages());

/** The reader said they are new to this language: the chapter end does not offer to mark its words Known (R18, Q4). */
export function noteNewTo(lang: string): void {
  if (newTo.peek().includes(lang)) return;
  newTo.value = [...newTo.peek(), lang];
  writeStored(NEW_TO_KEY, JSON.stringify(newTo.peek()));
}

export function saidNewTo(lang: string): boolean {
  return newTo.value.includes(lang);
}

/** Whether the reader is a beginner on this book, by their words in the language and what they know of the book. */
export function isBeginnerHere(savedWords: number, knownOfBook: number | null): boolean {
  return savedWords < BEGINNER_BELOW && knownOfBook !== null && knownOfBook < MOSTLY_NEW;
}

/** What the message says: that so many underlined words is normal, and what to tap. */
export function beginnerSlip(lang: string): { message: string; detail: string } {
  return {
    message: `Lots of underlined words? That is normal when you are new to ${languageName(lang)}.`,
    detail: `${pressWord()} only the words you want to learn. A word loses its underline once you mark it ${levels.peek().at(-1)?.name ?? 'Known'}.`,
  };
}

/**
 * Watch the lookups: after the third different word in a language, once the definition is closed and the reader is
 * back on the page, the slip comes if they are a beginner here. A place opened from the page (Practice, Vocabulary,
 * Contents, Settings...) goes first: the slip is about the page, so it waits until that place is closed. Another message
 * with a button goes first too; the slip comes once it has gone.
 */
export function watchForBeginners(): () => void {
  const looked = new Map<string, Set<string>>();
  return effect(() => {
    const open = definition.value;
    const lang = language.value;
    if (!lang) return;
    if (open) {
      const words = looked.get(lang) ?? new Set<string>();
      words.add(open.word);
      looked.set(lang, words);
      return;
    }
    const awayFromThePage = modal.value !== null || panel.value !== null;
    if ((looked.get(lang)?.size ?? 0) < LOOKUPS_BEFORE || beginnerSlipDoneIn().includes(lang) || actionToast.value || awayFromThePage) return;
    // A press on a place's button closes the definition first and opens the place a moment later: the slip waits that
    // moment, and a place opened in it cancels the slip (this effect runs again and clears the timer).
    const timer = setTimeout(() => showIfBeginner(lang), BACK_ON_THE_PAGE_MS);
    return () => clearTimeout(timer);
  });
}

function showIfBeginner(lang: string): void {
  const words = openBookWords();
  const known = words ? knownShare(bookCoverage(words, (word) => vocabulary.level(lang, word), levels.peek(), offPath.peek())) : null;
  // Words counted as every screen counts them (rule 8), not stored rows.
  if (!isBeginnerHere(savedWordCount(lang, levels.peek()).total, known)) return;
  beginnerSlipDone(lang);
  shownSlip = beginnerSlip(lang);
  showNotice(shownSlip.message, shownSlip.detail);
}
