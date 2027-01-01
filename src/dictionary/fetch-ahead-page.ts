/**
 * Connects fetch-ahead.ts to the page: the words on screen, read from the
 * word spans in the book's shadow root (scanned again when the page settles
 * and when spans are added, so that words marked late are picked up), the
 * reader's scrolling and chapter changes, the network, the tab's visibility,
 * the reader's own lookups and the setting. Lookups go through lookupWord,
 * so every route (fallback forms, search, compounds) is cached the same way
 * as a popup's. Where the language has no table of forms, words whose
 * dictionary form is not known are asked for too, whatever level they show,
 * so that they take their word's level when the answer comes.
 */
import { formTable } from '../forms/registry';
import { forms } from '../phrases/forms';
import { placeInChunk } from '../phrases/chunks';
import { KNOWN, type DictionaryEntry } from '../types';
import { isVocabularySpan } from '../reader/highlighter';
import { stopsAt } from '../reader/word-stops';
import { foregroundLookups, onForegroundLookups } from './lookup-events';
import { createFetchAhead, fetchAheadAllowed, type ConnectionInfo, type FetchAheadConditions, type FetchAhead, type FetchAheadClock, type LookupOutcome } from './fetch-ahead';
import { lookupWord } from './lookup';
import { isLookupCached, peekLookup } from './cached-lookup';
import { opensSentence } from './casing';
import { missedLately, rememberMissed } from './missed-words';
import { deviceSaysOffline, isOnline, lastConnectionFailure, onNetworkChange } from './network';
import { remoteSwitches } from './remote-switches';
import { isInStarterBook } from './starter-definitions';
import { fetchAheadSetting } from './settings';

/** What the page tells fetch-ahead; supplied by the app, which owns the reader. */
export interface FetchAheadPage {
  language(): string;
  /** The reader's scroller (outside the book's shadow root); null while there is none. */
  scroller(): HTMLElement | null;
  /** The word spans on screen, in reading order (the reader's wordsOnScreen). */
  spansOnScreen(): readonly HTMLElement[];
  /** Hear when another book or chapter is shown; returns a function that stops listening. */
  onChapter(listener: () => void): () => void;
  /** Hear of each word whose entry is found or was cached, with the entry (German verbs learn their particle ahead). */
  onEntry?(language: string, word: string, entry: DictionaryEntry): void;
  /**
   * Whether another place looks its own words up ahead now (Sort, sort-ahead.ts): the page's lookups then give way as
   * to the reader's own, so that no more than a few requests are out at once. Hear when that changes with `onYield`.
   */
  yields?(): boolean;
  onYield?(listener: () => void): () => void;
  /**
   * The first words to stop at in the chapter after the one shown, nearest first, each with how it is printed there:
   * looked up while this chapter's end is on screen, so that the next chapter's first words are ready when it opens.
   * None at the book's end.
   */
  nextChapterWords?(): Promise<readonly WordAhead[]>;
}

/** A word not on the page yet, as the page will print it, for its lookup. */
export interface WordAhead {
  /** Its lookup form, as a span's data-lookup or data-word. */
  word: string;
  /** How it is printed; none for a word with a lookup form of its own, looked up by that alone (printedAt). */
  printed?: PrintedWord;
}

/** The most candidate words taken from one screen; more than the per-page cap, as cached ones are skipped. */
const MAX_CANDIDATES = 60;
/** How long spans must stop being added before the words are read again. */
const MUTATION_SETTLE_MS = 300;
/** After a connection failure while the browser still says online, one try is allowed again after this long. */
const PROBE_AFTER_MS = 60_000;

const clock: FetchAheadClock = {
  now: () => Date.now(),
  setTimeout: (run, ms) => setTimeout(run, ms),
  clearTimeout: (timer) => clearTimeout(timer as ReturnType<typeof setTimeout>),
};

function connection(): (ConnectionInfo & EventTarget) | undefined {
  return (navigator as Navigator & { connection?: ConnectionInfo & EventTarget }).connection;
}

/**
 * Of the word spans on screen (`spans`, in reading order, as the reader finds them), the words the word-by-word mode
 * stops at, as the popup looks them up (a span's lookup form, else its word); then the other words on screen that
 * `alsoAsk` accepts (words shown as known whose dictionary form is not known yet).
 *
 * The reader finds the spans on screen from what is drawn there, whatever the chapter's length (screen-words.ts).
 * Before, every word of the chapter was gathered here to search among them, at each check: in a Chinese chapter of
 * 150,000 characters (80,000 words) that was the largest part of each step's work, and words in paragraphs left out of
 * the layout (far-text.ts), which have no box, misled the search (22 Dec 2026).
 */
export function wordsOnScreen(spans: readonly HTMLElement[], alsoAsk?: (span: HTMLElement, word: string) => boolean, printed?: Map<string, PrintedWord>): string[] {
  const words: string[] = [];
  const later: string[] = [];
  const seen = new Set<string>();
  for (const span of spans) {
    if (words.length + later.length >= MAX_CANDIDATES) break;
    if (span.dataset.cont !== undefined) continue;
    const word = span.dataset.lookup ?? span.dataset.word;
    if (!word || seen.has(word)) continue;
    if (printed && !span.dataset.lookup) printed.set(word, printedOf(span));
    if (stopsAt(span, 'not-known') || inPhraseBeingLearned(span)) words.push(word);
    else if (alsoAsk && isVocabularySpan(span) && alsoAsk(span, word)) later.push(word);
    else continue;
    seen.add(word);
  }
  return [...words, ...later];
}

/** A word of a saved phrase that is not known: the phrase's panel shows its definition (Word by word). */
function inPhraseBeingLearned(span: HTMLElement): boolean {
  const inPhrase = placeInChunk(span);
  return inPhrase !== null && inPhrase.level !== String(KNOWN);
}

/**
 * Whether the chapter's end (the row under its text) is on screen in `scroller`, whichever way the lines run: the
 * reader is about to go on to the next chapter.
 */
export function chapterEndOnScreen(scroller: HTMLElement): boolean {
  const root = scroller.querySelector(':scope > div')?.shadowRoot;
  if (!root) return false;
  const view = scroller.getBoundingClientRect();
  // The chapter end's cards, or the row with Go on under them (a hidden one takes no room).
  return [...root.querySelectorAll('.hl-chapter-end-row, .hl-banner-row-end')].some((row) => {
    const box = row.getBoundingClientRect();
    if (box.width === 0 && box.height === 0) return false;
    return box.top < view.bottom && box.bottom > view.top && box.left < view.right && box.right > view.left;
  });
}

/** How a word is printed where it was first read from the page, and whether it starts a sentence there (see casing.ts). */
export interface PrintedWord {
  text: string;
  opening: boolean;
  /** The text right before the word in its block (an Arabic verb after أَنْ is in the present, see arabic-vowels.ts). */
  before: string;
}

/** Elements whose start begins a new run of text: a sentence cannot go on across them. */
const BLOCK = /^(?:P|DIV|LI|H[1-6]|BLOCKQUOTE|TD|TH|DT|DD|SECTION|ARTICLE|BODY|FIGCAPTION|CAPTION|PRE)$/;

/** The last few characters of text before an element in its block (paragraph, heading, list item); '' at its start. */
export function textBefore(element: Node, chars = 8): string {
  let text = '';
  let node: Node | null = element;
  while (node && text.trim().length < chars) {
    while (node && !node.previousSibling) {
      node = node.parentNode;
      if (!node || (node instanceof Element && BLOCK.test(node.tagName))) return text;
    }
    if (!node) return text;
    node = node.previousSibling;
    if (node instanceof Element && BLOCK.test(node.tagName)) return text;
    text = (node?.textContent ?? '') + text;
  }
  return text;
}

/** What the setting, the connection and the tab say about looking words up before they are asked for. */
function deviceConditions(): Omit<FetchAheadConditions, 'foreground'> {
  const info = connection();
  const browserOnline = !deviceSaysOffline();
  return {
    // The site can turn fetch-ahead off for everyone (remote-switches.ts).
    allowed: remoteSwitches().fetchAhead && fetchAheadAllowed(fetchAheadSetting.value, info),
    saveData: info?.saveData === true,
    // A failed request says offline even where the browser says online; after a while one try is allowed again.
    online: isOnline() || (browserOnline && Date.now() - lastConnectionFailure() >= PROBE_AFTER_MS),
    hidden: document.visibilityState === 'hidden',
  };
}

/** Whether words may be looked up before the reader asks for them now: the setting allows it on this connection, data saver is off, the device is online and the tab is shown. */
export function mayLookAhead(): boolean {
  const c = deviceConditions();
  return c.allowed && !c.saveData && c.online && !c.hidden;
}

/** How the page prints a word span, for its lookup (as the panel asks for it): nothing for a span with a lookup form of its own. */
export function printedAt(span: HTMLElement): PrintedWord | null {
  if (span.dataset.lookup) return null;
  return printedOf(span);
}

function printedOf(span: HTMLElement): PrintedWord {
  const before = textBefore(span);
  return { text: span.textContent ?? '', opening: opensSentence(before), before };
}

/** A word together with its language, as the scheduler's key. */
export const fetchAheadKey = (language: string, word: string) => `${language}\n${word}`;
const keyOf = fetchAheadKey;
const split = (key: string) => {
  const at = key.indexOf('\n');
  return { language: key.slice(0, at), word: key.slice(at + 1) };
};

/** The page's fetch-ahead while it runs, for the words the reader marks. */
let askForMarked: ((key: string, as: PrintedWord | null) => void) | null = null;

/** Have a word the reader has just marked looked up before the page's other words, as the setting and the connection allow. */
export function lookUpMarked(language: string, word: string, span: HTMLElement): void {
  askForMarked?.(keyOf(language, word), printedAt(span));
}

/** Start fetching ahead on the page; returns a function that stops it. */
export function startFetchAhead(page: FetchAheadPage): () => void {
  /** The words last read from the page, until it moves or changes. */
  let words: string[] | null = null;
  /** How the words read from the page are printed there (Mutter for mutter), for the lookup. */
  const printed = new Map<string, PrintedWord>();
  /** The same for the words the reader marked: they are looked up when their page may be gone. */
  const printedMarked = new Map<string, PrintedWord>();
  /** Whether the chapter's end was on screen when the words were read. */
  let atEnd = false;
  /** The next chapter's first words, once read (keys), and how they are printed; null until asked for. */
  let after: { keys: string[]; printed: Map<string, PrintedWord> } | null = null;
  /** Counts the chapters shown, so that an answer for the chapter left is dropped; -1 while nothing is asked. */
  let chapter = 0;
  let askedFor = -1;
  const read = (): string[] => {
    if (words) return words;
    printed.clear();
    const scroller = page.scroller();
    const language = page.language();
    atEnd = scroller !== null && chapterEndOnScreen(scroller);
    // Without a table of forms, words shown as known whose dictionary form is not known are asked for too, after the others, so that they take their word's level.
    const formUnknown = formTable(language) ? undefined : (_span: HTMLElement, word: string) => !forms.known(language, word);
    words = scroller ? wordsOnScreen(page.spansOnScreen(), formUnknown, printed).map((word) => keyOf(language, word)) : [];
    return words;
  };
  const readAfter = (): string[] => {
    read();
    if (!atEnd || !page.nextChapterWords) return [];
    if (after) return after.keys;
    if (askedFor !== chapter) {
      const asking = (askedFor = chapter);
      const language = page.language();
      void page
        .nextChapterWords()
        .then((list) => {
          // Another chapter was opened meanwhile: these words are not the next chapter's any more.
          if (asking !== chapter) return;
          after = { keys: list.map((w) => keyOf(language, w.word)), printed: new Map(list.flatMap((w) => (w.printed ? [[w.word, w.printed] as const] : []))) };
          fetchAhead.check();
        })
        .catch(() => {});
    }
    return [];
  };
  const printedOfWord = (word: string): PrintedWord | undefined => printed.get(word) ?? after?.printed.get(word) ?? printedMarked.get(word);

  /** Look the word up as the panel will ask for it, `before` included: an Arabic verb after أَنْ is cached apart (arabic-vowels.ts). */
  const lookUp = async (key: string, request: { signal?: AbortSignal; onRequest?: () => void } = {}): Promise<LookupOutcome> => {
    const { language, word } = split(key);
    const as = printedOfWord(word);
    const result = await lookupWord(language, word, { ...request, background: true, ...(as && { printed: as.text, opening: as.opening, before: as.before }) });
    if (result.ok) {
      page.onEntry?.(language, word, result.entry);
      return 'found';
    }
    if (result.reason !== 'not-found') return 'failed';
    rememberMissed(key);
    return 'missing';
  };

  const fetchAhead: FetchAhead = createFetchAhead({
    clock,
    words: read,
    wordsAfter: readAfter,
    isCached: async (key) => {
      // A word with no entry when asked lately counts as cached: nothing to fetch (missed-words.ts).
      if (missedLately(key)) return true;
      const { language, word } = split(key);
      const as = printedOfWord(word);
      const print = as && { printed: as.text, opening: as.opening, before: as.before };
      const cached = await isLookupCached(language, word, print);
      // A starter book's word is on the device: it costs no request, so all of the page's words are read, however many.
      // Their dictionary forms are then known before the reader marks one ("are" is "be", as "is" is).
      if (!cached && (await isInStarterBook(language, word))) return (await lookUp(key)) !== 'failed';
      // A cached entry costs no request: reading it makes the word's dictionary form known (src/phrases/forms.ts).
      if (cached && !forms.known(language, word)) void lookupWord(language, word, { background: true, ...print }).catch(() => {});
      const entry = cached ? peekLookup(language, word, print ?? {}) : null;
      if (entry) page.onEntry?.(language, word, entry);
      return cached;
    },
    lookup: (key, signal, onRequest) => lookUp(key, { signal, onRequest }),
    conditions: () => ({ ...deviceConditions(), foreground: foregroundLookups() > 0 || page.yields?.() === true }),
  });

  const ask = (key: string, as: PrintedWord | null) => {
    if (as) printedMarked.set(split(key).word, as);
    fetchAhead.marked(key);
  };
  askForMarked = ask;

  const moved = () => {
    words = null;
    fetchAhead.moved();
  };
  const check = () => fetchAhead.check();

  // The scroller's scroll events do not bubble: caught on the way down.
  const onScroll = (event: Event) => {
    const scroller = page.scroller();
    if (scroller && event.target === scroller) moved();
  };
  window.addEventListener('scroll', onScroll, { capture: true, passive: true });
  window.addEventListener('resize', moved);
  document.addEventListener('visibilitychange', check);
  const info = connection();
  info?.addEventListener?.('change', check);

  // Spans added to the page (a chapter marked in slices, a language change): read the words again once it settles.
  let observed: ShadowRoot | null = null;
  let settle: ReturnType<typeof setTimeout> | undefined;
  const observer =
    typeof MutationObserver === 'undefined'
      ? null
      : new MutationObserver(() => {
          clearTimeout(settle);
          settle = setTimeout(() => {
            words = null;
            check();
          }, MUTATION_SETTLE_MS);
        });
  const observe = () => {
    const root = page.scroller()?.querySelector(':scope > div')?.shadowRoot ?? null;
    if (!observer || root === observed) return;
    observer.disconnect();
    observed = root;
    if (root) observer.observe(root, { childList: true, subtree: true });
  };

  const stops = [
    page.onChapter(() => {
      words = null;
      after = null;
      chapter++;
      observe();
      fetchAhead.chapterChanged();
    }),
    onNetworkChange(check),
    onForegroundLookups(check),
    fetchAheadSetting.subscribe(check),
    page.onYield?.(check) ?? (() => {}),
  ];
  observe();
  moved();

  return () => {
    if (askForMarked === ask) askForMarked = null;
    fetchAhead.stop();
    for (const stop of stops) stop();
    observer?.disconnect();
    clearTimeout(settle);
    window.removeEventListener('scroll', onScroll, { capture: true });
    window.removeEventListener('resize', moved);
    document.removeEventListener('visibilitychange', check);
    info?.removeEventListener?.('change', check);
  };
}
