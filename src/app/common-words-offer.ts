/**
 * "Do you already know other common words?" A reader who knows some of a language marks word after word Known at first.
 * After five by hand, once the word is closed or the page turned, a round of the book’s most common words is offered,
 * once per language, but never over the buttons at a chapter's end. It took the place of the question "How much Spanish
 * do you know?" before the book, which most readers did not want to answer before they had seen a page (first-impression
 * interviews, 24 Dec 2026).
 */
import { effect } from '@preact/signals';
import { chapterEndOnScreen } from '../dictionary/fetch-ahead-page';
import { pageTurns } from '../reader/page-turns';
import { reader } from './book-reader';
import { knowsMany, watchKnownByHand } from './known-by-hand';
import { beforeRoundTake, sortBeforeReading } from './sort';
import { hasFewWords, commonWordsOfferedIn, commonWordsOffered } from './sort-first';
import { actionToast, definition, language, modal, panel } from './state';

/** How long the reader is back on the page, with the word closed or the page turned, before the offer comes. */
const BACK_ON_THE_PAGE_MS = 600;

export function watchForKnownWords(): () => void {
  const stopHearing = watchKnownByHand();
  const stopWatching = effect(() => {
    void pageTurns.value;
    void reader.sectionIndex.value;
    // On a phone a story is scrolled, not turned: closing the word is the pause there.
    if (definition.value !== null) return;
    const lang = language.value;
    const timer = setTimeout(() => knowsMany(lang) && void offer(lang), BACK_ON_THE_PAGE_MS);
    return () => clearTimeout(timer);
  });
  return () => {
    stopHearing();
    stopWatching();
  };
}

async function offer(lang: string): Promise<void> {
  if (commonWordsOfferedIn(lang) || !hasFewWords(lang) || !pageIsFree()) return;
  const words = await beforeRoundTake();
  // The book, or what lies over it, may have changed while its words were counted: the next page turn asks again.
  if (!words || language.peek() !== lang || commonWordsOfferedIn(lang) || !pageIsFree()) return;
  const offered = {
    message: 'Do you already know other common words?',
    label: words === 1 ? 'Check 1 word' : `Check ${words} words`,
    run: () => sortBeforeReading(),
  };
  actionToast.value = offered;
  // At a chapter's end it lay over the buttons there: it is taken down as the reader comes to them, and offered again
  // in the text (first test with simulated readers, 25 Dec 2026).
  let withdrawn = false;
  const onScroll = () => {
    if (!atChapterEnd()) return;
    withdrawn = true;
    actionToast.value = null;
  };
  document.addEventListener('scroll', onScroll, { capture: true, passive: true });
  // It is about this book: it goes when the book is closed.
  const stop = effect(() => {
    if (actionToast.value === offered) {
      if (reader.book.value === null) actionToast.value = null;
      return;
    }
    document.removeEventListener('scroll', onScroll, { capture: true });
    if (!withdrawn) commonWordsOffered(lang);
    queueMicrotask(() => stop());
  });
}

function atChapterEnd(): boolean {
  const scroller = document.querySelector<HTMLElement>('.epub-scroller');
  return scroller !== null && chapterEndOnScreen(scroller);
}

function pageIsFree(): boolean {
  return modal.peek() === null && panel.peek() === null && definition.peek() === null && actionToast.peek() === null && !atChapterEnd();
}
