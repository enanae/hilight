/**
 * "Words I read past become Known" (R19 Q4, LingQ's "Paging moves to known"): an optional setting, off by default, for
 * a reader who knows many of a book's words. When it is on, the words that were on screen and then went off the top
 * of it as the reader moved on (scrolling or turning the page), and that the reader never gave a level or opened,
 * become Known. Each move forward is one change, with its own Undo.
 *
 * Words are marked only when the reader turns the page or scrolls on themselves (R21 design A, rosa-6): the page moving
 * on its own (the word panel making room, a word kept under the finger) marks nothing, and the words it took off the
 * top wait for the next turn. A word the panel moved to on its own is treated like any other (rosa-11): only a word the
 * reader opened by a tap or a click is left out (opened-by-tap.ts).
 *
 * Only words the reader had on screen count: a jump (Contents, a link, the next chapter) passes over text that was
 * never read, and it stays as it was. Going back up and down again passes the same words again, so a word the reader
 * set back to Unknown with Undo is marked again only if they read past it once more.
 */
import { isTextField } from './page-scroll';
import { effect, signal } from '@preact/signals';
import { readStored, writeStored } from '../storage';
import { KNOWN, UNKNOWN } from '../types';
import { undoSet, vocabulary } from '../vocab/vocabulary';
import { dropWords, recordChange, rowLevels } from '../vocab/changes';
import { titleOf } from './book-titles';
import { reader } from './book-reader';
import { noteBulkMark } from './diary';
import { language, showWordsChanged } from './state';
import { changedRows } from './changed-rows';
import { levelLabel } from './level-source';
import { pageTurns } from '../reader/page-turns';
import { forgetOpenedByTap, wasOpenedByTap } from './opened-by-tap';

export const READ_PAST_KEY = 'hilight-read-past-known';
/** Off for every reader until they turn it on. */
export const readPastKnown = signal(readStored(READ_PAST_KEY) === 'on');
effect(() => void writeStored(READ_PAST_KEY, readPastKnown.value ? 'on' : 'off'));

/** How long the page must rest after a scroll before the words read past are marked: a page turn ends well within it. */
const SETTLE_MS = 700;

/** A word seen on screen: its span and its place among the shown section's words. */
export interface SeenWord {
  span: HTMLElement;
  at: number;
}

/**
 * The words seen on screen in the section shown, by their place, so that each is marked once as it goes off the top.
 * Pure bookkeeping: what counts as a candidate is decided by the caller.
 */
export class ReadPast {
  private section = -1;
  private seen = new Map<number, HTMLElement>();

  /** Start again: another book, chapter or language. */
  reset(section: number): void {
    this.section = section;
    this.seen.clear();
  }

  /**
   * Note the words on screen now, and return those seen earlier that now lie before the screen (read past), each once.
   * A different section starts again and returns nothing.
   */
  move(section: number, onScreen: readonly SeenWord[]): HTMLElement[] {
    if (section !== this.section) this.reset(section);
    if (onScreen.length === 0) return [];
    const first = onScreen[0]!.at;
    const passed: HTMLElement[] = [];
    for (const [at, span] of this.seen) {
      if (at >= first) continue;
      passed.push(span);
      this.seen.delete(at);
    }
    for (const { span, at } of onScreen) this.seen.set(at, span);
    return passed;
  }
}

/** The words among `spans` to mark Known: never given a level, ones the app may mark on its own (`mayMark`), and not opened. Each once. */
export function wordsToMark(lang: string, spans: readonly HTMLElement[], wasOpened: (word: string) => boolean, mayMark: (span: HTMLElement) => boolean = (span) => reader.mayMarkUnasked(span)): string[] {
  const words = new Set<string>();
  for (const span of spans) {
    const word = span.dataset.word;
    // Names and pieces of words are left out as Mark the rest leaves them out (one rule, see reader/unasked.ts).
    if (!word || !span.isConnected || !mayMark(span)) continue;
    if ((vocabulary.level(lang, word) || UNKNOWN) !== UNKNOWN) continue;
    const key = vocabulary.levelWord(lang, word);
    // A word the reader set themselves, even to Unknown, keeps their choice.
    if (vocabulary.changedAt(lang, key) !== undefined || wasOpened(key)) continue;
    words.add(key);
  }
  return [...words];
}

const tracker = new ReadPast();
/** Words read past since the last mark, gathered at each look at the screen. */
let pending: HTMLElement[] = [];
/** Whether the reader moved the page on themselves (a page turn, a scroll of their own) since the last mark. */
let turned = false;
/**
 * Whether the page may show other words than at the last look: it scrolled, or another chapter or book came. A press
 * on a page that has not moved since needs no look, and a look then made the browser lay out the page at once, in the
 * press's own frame (speed budget, 13 Dec 2026: 100-280 ms at each touch or key on a slowed phone).
 */
let movedSinceLook = true;

/** A finger that moves this far on the page is scrolling it, not tapping a word. */
const DRAG_PX = 10;
/** Keys that scroll the page or turn it. */
const MOVING_KEYS = new Set([' ', 'PageDown', 'PageUp', 'ArrowDown', 'ArrowUp', 'Home', 'End']);

/** Where a scroll or a gesture moves the book: its text, or for a key also nothing in particular and the page's bars. */
const BOOK = '.epub-scroller';
const SENDS_KEYS_TO_BOOK = '#footline, .running-head';

/** Whether `event` moves the book, not a list or a page that lies over it (Settings, Vocabulary, the word panel). */
function movesTheBook(event: Event): boolean {
  // The book's words are in a shadow root: seen from the window, the target is the element that holds them.
  const target = event.target;
  if (!(target instanceof Element)) return false;
  if (target.closest(BOOK)) return true;
  return event.type === 'keydown' && (target === document.body || target.closest(SENDS_KEYS_TO_BOOK) !== null);
}

/** Look at the screen: note its words and gather those read past. */
function look(): void {
  // While a long chapter is still being marked, the places of its words are not final.
  if (!reader.book.peek() || reader.marking.peek()) return;
  movedSinceLook = false;
  pending.push(...tracker.move(reader.sectionIndex.peek(), reader.wordsOnScreen()));
}

async function markReadPast(): Promise<void> {
  look();
  const passed = pending;
  pending = [];
  if (!readPastKnown.peek() || passed.length === 0) return;
  const lang = language.peek();
  const words = wordsToMark(lang, passed, (word) => wasOpenedByTap(lang, word));
  if (words.length === 0) return;
  const previous = await vocabulary.set(
    lang,
    words.map((word) => ({ word, level: KNOWN })),
  );
  if (previous.length === 0) return;
  noteBulkMark(lang, words, KNOWN);
  const undo = undoSet(vocabulary, lang, previous);
  // Kept in Changes too, one line per book and day, where it can be undone for 30 days (story KW4).
  const book = reader.book.peek();
  const recorded = recordChange(lang, { kind: 'read-past', ...(book && { book: titleOf(book) }) }, previous, rowLevels(vocabulary.saved(lang)));
  // The first word and a count, and the list of them a press away, each with its Undo (R21 design A).
  showWordsChanged(
    {
      language: lang,
      words: changedRows(lang, previous, KNOWN),
      undo: async (only) => {
        const back = await undo(only);
        noteBulkMark(lang, only ? [...only] : words, KNOWN, true);
        // The line in Changes keeps the day's other pages: only these words leave it.
        await dropWords(await recorded, only ? [...only] : previous.map((p) => p.word));
        return back;
      },
    },
    levelLabel,
  );
}

/** Follow the reader: words opened, and each move forward once the page rests. Returns a stop function. */
export function watchReadPast(): () => void {
  const stopBook = effect(() => {
    void reader.book.value;
    void language.value;
    forgetOpenedByTap();
    tracker.reset(-1);
    pending = [];
    turned = false;
    movedSinceLook = true;
  });
  // Next page, Previous page, a tap on the page's edge, a key, a swipe across pages.
  let turns = pageTurns.peek();
  const stopTurns = pageTurns.subscribe((now) => {
    if (now !== turns) turned = true;
    turns = now;
  });
  // Turning the setting on starts from the page shown: what was read before stays as it was.
  const stopSetting = effect(() => {
    if (readPastKnown.value) {
      tracker.reset(-1);
      pending = [];
      turned = false;
    }
  });
  let timer: ReturnType<typeof setTimeout> | undefined;
  // Scroll events do not bubble; the reader's scroller is reached in the capture phase.
  // The screen is looked at as a move starts (the page as it was read) and once it rests.
  const onScroll = (event: Event) => {
    if (!movesTheBook(event)) return;
    movedSinceLook = true;
    if (timer === undefined) look();
    clearTimeout(timer);
    timer = setTimeout(() => {
      timer = undefined;
      // Moved by the app, not the reader: the words it took off the top wait for the reader's next turn.
      if (!turned) return look();
      turned = false;
      void markReadPast();
    }, SETTLE_MS);
  };
  window.addEventListener('scroll', onScroll, { capture: true, passive: true });
  // A page turn without a glide (a key, a tap at the edge, reduced motion) moves before its first scroll event: the
  // screen is looked at as the reader acts, before it moves.
  const beforeMove = (event: Event) => {
    // A key typed in a field (Vocabulary's search, a note) moves nothing: the screen is not read at each key.
    if (event.type === 'keydown' && isTextField(event.target)) return;
    if (timer === undefined && movedSinceLook) look();
    // A wheel or a scrolling key moves the page on; a tap or a click on a word does not.
    if (event.type === 'wheel' || (event.type === 'keydown' && MOVING_KEYS.has((event as KeyboardEvent).key))) turned ||= movesTheBook(event);
  };
  const acts = ['keydown', 'pointerdown', 'wheel', 'touchstart'] as const;
  for (const type of acts) window.addEventListener(type, beforeMove, { capture: true, passive: true });
  // A finger that drags the page, or a mouse on its scroll bar, scrolls it on; a tap on a word does not, nor a drag
  // across words (a phrase).
  let down: { x: number; y: number } | null = null;
  const onTouchStart = (event: TouchEvent) => {
    const touch = event.touches[0];
    down = touch && event.touches.length === 1 && movesTheBook(event) ? { x: touch.clientX, y: touch.clientY } : null;
  };
  const onTouchMove = (event: TouchEvent) => {
    const touch = event.touches[0];
    if (down && touch && Math.hypot(touch.clientX - down.x, touch.clientY - down.y) >= DRAG_PX) turned = true;
  };
  const onMouseDown = (event: PointerEvent) => {
    if (!movesTheBook(event)) return;
    const on = event.composedPath()[0];
    // Past the element's inner box: on its scroll bar.
    if (event.pointerType === 'mouse' && on instanceof HTMLElement && on.clientWidth > 0 && (event.offsetX >= on.clientWidth || event.offsetY >= on.clientHeight)) turned = true;
  };
  window.addEventListener('touchstart', onTouchStart, { capture: true, passive: true });
  window.addEventListener('touchmove', onTouchMove, { capture: true, passive: true });
  window.addEventListener('pointerdown', onMouseDown, { capture: true, passive: true });
  // And once a chapter is shown and its words marked: the first screen, before any move.
  const stopShown = effect(() => {
    void reader.sectionIndex.value;
    movedSinceLook = true;
    if (reader.marking.value || !reader.book.value) return;
    requestAnimationFrame(() => look());
  });
  return () => {
    clearTimeout(timer);
    window.removeEventListener('scroll', onScroll, { capture: true });
    for (const type of acts) window.removeEventListener(type, beforeMove, { capture: true });
    window.removeEventListener('touchstart', onTouchStart, { capture: true });
    window.removeEventListener('touchmove', onTouchMove, { capture: true });
    window.removeEventListener('pointerdown', onMouseDown, { capture: true });
    stopShown();
    stopTurns();
    stopBook();
    stopSetting();
  };
}
