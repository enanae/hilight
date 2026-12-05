/**
 * Sort first (stories SF4 and SF5): readers who already know many words are asked to Sort before reading. Before page
 * one, once per language, a short block above the first paragraph (SF4); at the chapter ends of the first book in a
 * language, "Sort the most used first" on the Mark the rest card (SF5, in chapter-end.tsx).
 */
import { signal } from '@preact/signals';
import type { JSX } from 'preact';
import { render } from 'preact';
import { readStored, writeStored } from '../storage';
import { vocabulary } from '../vocab/vocabulary';
import { reader } from './actions';
import { readingStarted, sortBeforeReading } from './sort';
import { languageName } from './state';
import { shelf } from './shelf';
import { Icon } from './components/Icon';

/** Under this many words with a level in a language, a book opening offers to sort first (SF4). */
export const OFFER_BELOW = 100;
/** Under this many, the chapter ends of the first book in a language offer "Sort the most used first" (SF5). */
export const CHAPTER_OFFER_BELOW = 300;

/** The languages the block before page one was shown in: it never comes back there. */
export const SORT_FIRST_KEY = 'hilight-sort-first-shown';

export function shownIn(): string[] {
  try {
    const value: unknown = JSON.parse(readStored(SORT_FIRST_KEY) ?? '[]');
    return Array.isArray(value) ? value.filter((v): v is string => typeof v === 'string') : [];
  } catch {
    return [];
  }
}

function markShown(lang: string): void {
  mergeShown([lang]);
}

/** Add languages to those the block was shown in (a restored backup's too: it does not come back there). */
export function mergeShown(langs: readonly string[]): void {
  const shown = shownIn();
  const more = langs.filter((lang, i) => !shown.includes(lang) && langs.indexOf(lang) === i);
  if (more.length > 0) writeStored(SORT_FIRST_KEY, JSON.stringify([...shown, ...more]));
}

/** The block before page one is on the page: the first-open tip waits for the next page (SF4). */
export const sortFirstOffered = signal(false);

/** Readers with few words in a language are offered to sort first, above the first paragraph, once per language (SF4). */
export async function offerSortFirst(lang: string): Promise<void> {
  if (shownIn().includes(lang) || vocabulary.saved(lang).length >= OFFER_BELOW) return;
  const book = reader.book.peek();
  await reader.whenMarked();
  if (reader.book.peek() !== book || shownIn().includes(lang)) return;
  let drawn: HTMLElement | null = null;
  let observer: IntersectionObserver | null = null;
  let stopWatching = () => {};
  const remove = reader.showLead((box) => {
    if (!box) {
      observer?.disconnect();
      stopWatching();
      if (drawn) render(null, drawn);
      drawn = null;
      sortFirstOffered.value = false;
      return;
    }
    drawn = box;
    render(<SortFirstOffer lang={lang} onRead={() => remove?.()} />, box);
    sortFirstOffered.value = true;
    // Scrolled past, it has been seen: it does not come back in this language.
    const host = (box.getRootNode() as ShadowRoot).host;
    if (typeof IntersectionObserver === 'function') {
      observer = new IntersectionObserver(([entry]) => {
        if (entry && !entry.isIntersecting && entry.boundingClientRect.bottom <= (entry.rootBounds?.top ?? 0)) markShown(lang);
      });
      observer.observe(host);
    }
  });
  if (!remove) return;
  // Start reading at a round's end takes it away too (SF2).
  const at = readingStarted.peek();
  stopWatching = readingStarted.subscribe((now) => {
    if (now !== at) remove();
  });
}

/** The block before page one (SF4, study A1): in the book's look, Sort first and Start reading side by side. */
function SortFirstOffer({ lang, onRead }: { lang: string; onRead(): void }): JSX.Element {
  return (
    <section class="hl-before" aria-label="Sort first" lang="en" dir="ltr">
      <p class="hl-before-title">Already read some {languageName(lang)}?</p>
      <p class="hl-before-text">Every word has a line until you tell HiLight you know it. Sort the words this book uses most, then start reading with fewer lines.</p>
      <div class="hl-before-buttons">
        <button
          type="button"
          class="hl-end-button hl-end-primary"
          onClick={() => {
            markShown(lang);
            sortBeforeReading();
          }}
        >
          Sort first <Icon name="chevron-right" size={18} />
        </button>
        <button
          type="button"
          class="hl-end-button"
          onClick={() => {
            markShown(lang);
            onRead();
          }}
        >
          Start reading
        </button>
      </div>
    </section>
  );
}

/** The open book is the reader's first in this language: no other book on the shelf is in it (SF5). */
export function firstBookIn(lang: string): boolean {
  // The open book may be on the shelf already: one there is still the first.
  return shelf.value.filter((b) => b.language === lang).length <= 1;
}
