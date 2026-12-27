/**
 * The message for a reader with almost no saved words in a language, on a book they know little of (study D2-B): once
 * they have looked up a word, they are told once that so many underlined words is normal at the start. It is a notice in
 * the page's one message place, with × only, and goes with the reader's next step like every message (round A, MA9).
 * It names no beginner: one who had lived in Sweden for eight years was insulted by "new to Swedish" (interviews, 24
 * Dec 2026).
 */
import { effect } from '@preact/signals';
import { readStored, writeStored } from '../storage';
import { bookCoverage, knownShare } from '../vocab/coverage';
import { vocabulary } from '../vocab/vocabulary';
import { openBookWords } from './book-words';
import { pressWord } from './input-modality';
import { offPath } from './level-order';
import { actionToast, definition, language, levels, modal, panel, showNotice } from './state';
import { knowsMany } from './known-by-hand';
import { savesAtLeast } from '../vocab/word-count';

/** The languages the slip was shown in: it never comes there again. */
export const BEGINNER_SLIP_KEY = 'hilight-beginner-slip-shown';
/** Fewer saved words than this in the language: a beginner. */
export const BEGINNER_BELOW = 10;
/** Different words looked up in this visit before the slip comes: with three, it came after the first story was read. */
export const LOOKUPS_BEFORE = 1;
/** Knowing less of the book than this share of its running words: most of the page is underlined. */
export const MOSTLY_NEW = 0.3;
/** How long the reader stays on the page, after the definition closes, before the slip comes. */
export const BACK_ON_THE_PAGE_MS = 600;

export function beginnerSlipDoneIn(): string[] {
  try {
    const value: unknown = JSON.parse(readStored(BEGINNER_SLIP_KEY) ?? '[]');
    return Array.isArray(value) ? value.filter((v): v is string => typeof v === 'string') : [];
  } catch {
    return [];
  }
}

/** The slip never comes in this language again. */
export function beginnerSlipDone(lang: string): void {
  const done = beginnerSlipDoneIn();
  if (!done.includes(lang)) writeStored(BEGINNER_SLIP_KEY, JSON.stringify([...done, lang]));
}

/** Whether a reader who knows this share of the open book meets mostly new words in it; not when that is unknown. */
export function isMostlyNew(knownOfBook: number | null): boolean {
  return knownOfBook !== null && knownOfBook < MOSTLY_NEW;
}

/** What the message says: that so many underlined words is normal, and what to tap. */
export function beginnerSlip(): { message: string; detail: string } {
  return {
    message: 'Lots of underlined words? That is normal at the start.',
    detail: `${pressWord()} only the words you want to learn. A word loses its underline once you mark it ${levels.peek().at(-1)?.name ?? 'Known'}.`,
  };
}

/**
 * Watch the lookups: after the first word in a language, once the definition is closed and the reader is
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
    // The first word can be closed before the book's words are counted: this runs again once they are.
    if (openBookWords() === null) return;
    // A press on a place's button closes the definition first and opens the place a moment later: the slip waits that
    // moment, and a place opened in it cancels the slip (this effect runs again and clears the timer).
    const timer = setTimeout(() => showIfBeginner(lang), BACK_ON_THE_PAGE_MS);
    return () => clearTimeout(timer);
  });
}

function showIfBeginner(lang: string): void {
  // Asked first, and answered after ten words: this runs each time a definition closes, and until 23 Dec 2026 it went
  // through all the reader's saved words and all the words of the book each time. Words counted as every screen counts
  // them (rule 8), not stored rows.
  if (savesAtLeast(lang, BEGINNER_BELOW, levels.peek())) return;
  const words = openBookWords();
  const known = words ? knownShare(bookCoverage(words, (word) => vocabulary.level(lang, word), levels.peek(), offPath.peek())) : null;
  // A reader who marks word after word Known is offered a round of common words instead (common-words-offer.ts).
  if (!isMostlyNew(known) || knowsMany(lang)) return;
  beginnerSlipDone(lang);
  const slip = beginnerSlip();
  showNotice(slip.message, slip.detail);
}
