/**
 * "Words I read past become Known" (R19 Q4, LingQ's "Paging moves to known"): an optional setting, off by default, for
 * a reader who knows many of a book's words. When it is on, the words that were on screen and then went off the top
 * of it as the reader moved on (scrolling or turning the page), and that the reader never gave a level or opened,
 * become Known. Each move forward is one change, with its own Undo.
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
import { reader } from './actions';
import { noteBulkMark } from './diary';
import { definition, language, showWordsChanged } from './state';
import { changedRows } from './changed-rows';
import { levelLabel } from './level-source';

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

/** Words the reader opened (a definition, a word's panel) since the book was opened: they are not "read past". */
const opened = new Set<string>();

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

/** Look at the screen: note its words and gather those read past. */
function look(): void {
  // While a long chapter is still being marked, the places of its words are not final.
  if (!reader.book.peek() || reader.marking.peek()) return;
  pending.push(...tracker.move(reader.sectionIndex.peek(), reader.wordsOnScreen()));
}

async function markReadPast(): Promise<void> {
  look();
  const passed = pending;
  pending = [];
  if (!readPastKnown.peek() || passed.length === 0) return;
  const lang = language.peek();
  const words = wordsToMark(lang, passed, (word) => opened.has(word));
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
  const stopOpened = effect(() => {
    const shown = definition.value;
    if (shown?.word) opened.add(vocabulary.levelWord(language.peek(), shown.word));
  });
  const stopBook = effect(() => {
    void reader.book.value;
    void language.value;
    opened.clear();
    tracker.reset(-1);
    pending = [];
  });
  // Turning the setting on starts from the page shown: what was read before stays as it was.
  const stopSetting = effect(() => {
    if (readPastKnown.value) {
      tracker.reset(-1);
      pending = [];
    }
  });
  let timer: ReturnType<typeof setTimeout> | undefined;
  // Scroll events do not bubble; the reader's scroller is reached in the capture phase.
  // The screen is looked at as a move starts (the page as it was read) and once it rests.
  const onScroll = () => {
    if (timer === undefined) look();
    clearTimeout(timer);
    timer = setTimeout(() => {
      timer = undefined;
      void markReadPast();
    }, SETTLE_MS);
  };
  window.addEventListener('scroll', onScroll, { capture: true, passive: true });
  // A page turn without a glide (a key, a tap at the edge, reduced motion) moves before its first scroll event: the
  // screen is looked at as the reader acts, before it moves.
  const beforeMove = (event: Event) => {
    // A key typed in a field (Vocabulary's search, a note) moves nothing: the screen is not read at each key.
    if (event.type === 'keydown' && isTextField(event.target)) return;
    if (timer === undefined) look();
  };
  const acts = ['keydown', 'pointerdown', 'wheel', 'touchstart'] as const;
  for (const type of acts) window.addEventListener(type, beforeMove, { capture: true, passive: true });
  // And once a chapter is shown and its words marked: the first screen, before any move.
  const stopShown = effect(() => {
    void reader.sectionIndex.value;
    if (reader.marking.value || !reader.book.value) return;
    requestAnimationFrame(() => look());
  });
  return () => {
    clearTimeout(timer);
    window.removeEventListener('scroll', onScroll, { capture: true });
    for (const type of acts) window.removeEventListener(type, beforeMove, { capture: true });
    stopShown();
    stopOpened();
    stopBook();
    stopSetting();
  };
}
