/**
 * The reader's place in vertical text shown in whole pages: the first word of the page as they last left it. A change
 * of the screen's size keeps this word, not the number of the page: a page on a phone on its side holds other words
 * than one held upright, and each turn, or fold, moved the book back by a page or more (24 Dec 2026). A change of size
 * does not note the word anew, so turning back shows the page the reader had.
 */

/** The page's first word is noted once the page has stood this long; asked again, a few times, while the words are not marked yet. */
const NOTE_AFTER_MS = 120;
const NOTE_AGAIN_MS = 400;
const NOTE_TRIES = 25;

export interface ReadersWordOptions {
  /** The section's words in reading order. */
  words: () => readonly HTMLElement[];
  /** The first of them on screen; it may stand before the page's start, hidden, at the end of the scroll. */
  firstWord: () => HTMLElement | null;
  /** Whether a word stands before the start of the page shown. */
  beforePage: (word: HTMLElement) => boolean;
}

export interface ReadersWord {
  /** The word, while it is still in the text. */
  word(): HTMLElement | null;
  /** The reader went to another page: its first word is noted in a moment. */
  pageShown(): void;
  stop(): void;
}

export function createReadersWord({ words, firstWord, beforePage }: ReadersWordOptions): ReadersWord {
  let noted: HTMLElement | null = null;
  let timer: ReturnType<typeof setTimeout> | undefined;

  function note(tries: number): void {
    const all = words();
    const first = firstWord();
    let at = first ? all.indexOf(first) : -1;
    while (at >= 0 && at < all.length - 1 && beforePage(all[at]!)) at++;
    noted = all[at] ?? null;
    if (!noted && tries > 1) timer = setTimeout(() => note(tries - 1), NOTE_AGAIN_MS);
  }

  return {
    word: () => (noted?.isConnected ? noted : null),
    pageShown() {
      noted = null;
      clearTimeout(timer);
      timer = setTimeout(() => note(NOTE_TRIES), NOTE_AFTER_MS);
    },
    stop: () => clearTimeout(timer),
  };
}
