/**
 * The title page of a book opened for the first time (SP5), and the readers a round of common words is offered to
 * (common-words-offer.ts).
 */
import { signal } from '@preact/signals';
import type { JSX } from 'preact';
import { render } from 'preact';
import { useLayoutEffect, useRef } from 'preact/hooks';
import { readStored, writeStored } from '../storage';
import { reader } from './book-reader';
import { readingStarted } from './sort';
import { levels, showsHanja } from './state';
import { savesAtLeast } from '../vocab/word-count';
import { titleOf } from './book-titles';
import type { Book } from '../types';
import { primaryLanguage } from '../text/word-key';

/** Under this many words with a level in a language, a round of its common words is offered. */
export const OFFER_BELOW = 100;
/** The languages the round of common words was offered in, or its question before the book answered (until 24 Dec 2026). */
export const SORT_FIRST_KEY = 'hilight-sort-first-shown';

export function shownIn(): string[] {
  try {
    const value: unknown = JSON.parse(readStored(SORT_FIRST_KEY) ?? '[]');
    return Array.isArray(value) ? value.filter((v): v is string => typeof v === 'string') : [];
  } catch {
    return [];
  }
}

/** Whether the round of common words was offered in this language, or its question before the book was answered in an earlier version. */
export function commonWordsOfferedIn(lang: string): boolean {
  return shownIn().includes(lang);
}

export function commonWordsOffered(lang: string): void {
  mergeShown([lang]);
}

/** Whether the reader has too few words in the language for the round of common words to be done with. */
export function hasFewWords(lang: string): boolean {
  return !savesAtLeast(lang, OFFER_BELOW, levels.peek());
}

/** Add languages to those the block was shown in (a restored backup's too: it does not come back there). */
export function mergeShown(langs: readonly string[]): void {
  const shown = shownIn();
  const more = langs.filter((lang, i) => !shown.includes(lang) && langs.indexOf(lang) === i);
  if (more.length > 0) writeStored(SORT_FIRST_KEY, JSON.stringify([...shown, ...more]));
}

/** 'off' leaves the title page out: the browser tests written before it (7 Dec 2026) start with it so. */
export const TITLE_PAGE_KEY = 'hilight-title-page';

/** The title page is up. */
export const titlePageShown = signal(false);

/**
 * The page before reading (story SP5): a book opened for the first time shows its title page, with "Start reading" at
 * the bottom. No question comes before the text: readers did not want to answer how much they know before they had seen
 * a page (first-impression interviews, 24 Dec 2026). What the questions were for comes where it is needed: a round of
 * common words after a few words marked Known (common-words-offer.ts), hanja at the first word that has them
 * (HanjaQuestion.tsx), and what a tap does in Settings.
 */
export async function offerTitlePage(lang: string, firstOpen: boolean): Promise<void> {
  // A reader who read Korean before the hanja question existed saw every word's hanja: they keep seeing them until they
  // say otherwise, instead of losing them without a word (word parts walkthrough, root cause 3).
  if (primaryLanguage(lang) === 'ko' && showsHanja.peek() === null && !hasFewWords(lang)) showsHanja.value = true;
  if (!firstOpen) return;
  const book = reader.book.peek();
  await reader.whenMarked();
  if (book === null || reader.book.peek() !== book || readStored(TITLE_PAGE_KEY) === 'off') return;
  showTitlePage(book);
}

/**
 * The book's title page (SP5, drawing 03), above its first paragraph the first time a book opens: its title in the
 * book face, its author, the ornament, and "Start reading" at the bottom of the screen, in the thumb's reach. Start
 * reading, or Sort's own Start reading, takes it away; the first paragraph is then at the top.
 */
function showTitlePage(book: Book): void {
  let drawn: HTMLElement | null = null;
  let stopWatching = () => {};
  const remove = reader.showLead((box) => {
    if (!box) {
      stopWatching();
      if (drawn) render(null, drawn);
      drawn = null;
      titlePageShown.value = false;
      return;
    }
    drawn = box;
    render(<TitlePage book={book} onRead={() => remove?.()} />, box);
    titlePageShown.value = true;
  });
  if (!remove) {
    titlePageShown.value = false;
    return;
  }
  const at = readingStarted.peek();
  stopWatching = readingStarted.subscribe((now) => {
    if (now !== at) remove();
  });
}

/** The left and right padding of the book's text box that `host` stands in. */
function sideMargins(host: HTMLElement): number {
  const content = host.parentElement?.closest<HTMLElement>('.book-content');
  if (!content) return 0;
  const style = getComputedStyle(content);
  return (parseFloat(style.paddingLeft) || 0) + (parseFloat(style.paddingRight) || 0);
}

function TitlePage({ book, onRead }: { book: Book; onRead(): void }): JSX.Element {
  const page = useRef<HTMLElement>(null);
  // As tall as the screen: the title page is a page of its own, the text starts under it.
  useLayoutEffect(() => {
    const el = page.current;
    if (!el) return;
    // Its box is in a shadow root of its own, inside the book's: up through both to the book's scroller.
    const host = (el.getRootNode() as ShadowRoot).host as HTMLElement;
    let at: Node = host;
    let scroller: HTMLElement | null = null;
    while (!scroller && at.getRootNode() instanceof ShadowRoot) {
      at = (at.getRootNode() as ShadowRoot).host;
      scroller = (at as HTMLElement).closest<HTMLElement>('.epub-scroller');
    }
    if (!scroller) return;
    // In vertical text the page is a strip before the first column, as wide as the screen less the text's own margins
    // at its sides: as wide as the screen, it ran past the left edge and cut "Start reading" (red team 21 Dec, S-5).
    if (host.dataset.writing === 'vertical-rl') el.style.width = `${scroller.clientWidth - sideMargins(host)}px`;
    else el.style.minHeight = `${scroller.clientHeight}px`;
  }, []);
  return (
    <section ref={page} class="hl-title-page" aria-label="Title page" lang="en" dir="ltr">
      <div class="hl-title-page-face">
        <p class="hl-title-page-title" lang={book.language || undefined}>
          {titleOf(book)}
        </p>
        {book.author && <p class="hl-title-page-author">{book.author}</p>}
        <p class="hl-end-ornament" aria-hidden="true">
          ❦
        </p>
      </div>
      <button type="button" class="hl-end-button hl-end-primary hl-title-page-start" onClick={onRead}>
        Start reading
      </button>
    </section>
  );
}
