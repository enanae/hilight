/**
 * The reader: shows the open book one spine section at a time in a host
 * element inside a scroll container, keeps the word colours in step with the
 * vocabulary, and turns gestures and commands into navigation and grades.
 */
import { batch, effect, signal, untracked, type ReadonlySignal } from '@preact/signals-core';
import { tokenize } from '../text/tokenizer';
import { DEFAULT_LEVELS, displayLevel, nextLevel, type LevelConfig } from '../levels/config';
import { KNOWN, UNKNOWN, type Book, type BookLocation, type Level, type Section, type TocItem, type WordLevel } from '../types';
import type { Vocabulary } from '../vocab/vocabulary';
import { forwardEdge, scrollAxis, smoothScroll } from './axis';
import { listenForWordGestures } from './gestures';
import { highlightWords, isVocabularySpan, paintLevels, unwrapWords, wordSpans } from './highlighter';
import { entriesIn, partAt, sectionParts, type Part } from './parts';
import { createReviewSession, reviewable, type ReviewMove, type ReviewSession } from './review';
import { createSectionView, type SectionView } from './section-view';
import { measureSections, textProgress, type TextLengthStore } from './text-lengths';

export interface ReaderElements {
  scroller: HTMLElement;
  host: HTMLElement;
}

export interface ReaderOptions {
  vocabulary: Vocabulary;
  /** Called when the reader asks for a word's definition (long press, right-click). */
  onDefine(span: HTMLElement): void;
  /** The reader's setting to show books that ask for vertical text that way; the reader follows it (see setVerticalText). */
  verticalText?: ReadonlySignal<boolean>;
  /**
   * Called when review moves on into another contents entry or section, with
   * the label of the part it is now in (null when no entry names it) and the
   * direction: 1 forward, -1 back.
   */
  onReviewCrossed?(label: string | null, dir: 1 | -1): void;
  /** Keeps the measured text lengths of a book between visits, so that its percentage is there at once. */
  textLengths?: TextLengthStore;
  /** The reader's levels, in order: a tap moves a word to the next, and the counts follow them. The default's when absent. */
  levels?: ReadonlySignal<LevelConfig>;
}

/** Word spans by the level they are shown as (see displayLevel): every configured level's id, 0 when it has none. */
export type WordCounts = Readonly<Partial<Record<Level, number>>>;

export interface Reader {
  readonly book: ReadonlySignal<Book | null>;
  readonly sectionIndex: ReadonlySignal<number>;
  /** A section is being loaded. */
  readonly busy: ReadonlySignal<boolean>;
  /** Word spans in the part of the shown section on screen (see partLabel), by the level they are shown as; names and grammar words are not counted. */
  readonly counts: ReadonlySignal<WordCounts>;
  /**
   * The label of the contents entry for the chapter on screen, or null when
   * no entry points into the shown section. When a section holds several
   * chapters (two or more contents entries point into it), it is divided at
   * their elements into parts, and the part on screen is the one that holds
   * the first word on screen; "Mark known", review and the counts work on that part.
   */
  readonly partLabel: ReadonlySignal<string | null>;
  /**
   * How far through the book the reader is, 0..1: the share of the book's
   * text before the place on screen (see text-lengths.ts). Null while the
   * sections are being measured, after a book is opened for the first time.
   * A book with no text at all counts sections instead.
   */
  readonly progress: ReadonlySignal<number | null>;
  /** The shown section runs right to left (the computed direction of its content's first element). */
  readonly rtl: ReadonlySignal<boolean>;
  /** The book is shown top to bottom, lines running right to left, and the page scrolls to the left. */
  readonly vertical: ReadonlySignal<boolean>;
  readonly review: ReviewSession;

  /** Attach to the page; call once the elements exist. Returns a detach function. */
  mount(elements: ReaderElements): () => void;
  open(book: Book, language: string, at?: { sectionIndex: number; scrollFraction: number }): Promise<void>;
  /** Close the book (book.close()) and end review. */
  close(): void;
  /** Re-highlight the shown section in another language. */
  setLanguage(language: string): void;
  /** The reader's setting: show books that ask for vertical text that way. Keeps the reading position. */
  setVerticalText(on: boolean): void;
  goTo(location: BookLocation): Promise<void>;
  nextSection(): Promise<void>;
  previousSection(): Promise<void>;
  /** Scroll one screen (with 40 px overlap), or move to the next / previous section at the end. */
  pageForward(): Promise<void>;
  pageBack(): Promise<void>;
  /** Where the reader is, for saving: section and scroll position as a fraction 0..1. */
  position(): { sectionIndex: number; scrollFraction: number };
  /** Set every unknown word (level 0) of the part on screen to known; words at the reader's own levels and names stay. Returns the previous levels (for undo) and how many words at the reader's levels were left alone. */
  markSectionKnown(): Promise<{ previous: WordLevel[]; kept: number }>;
  /** Move a word span's level on to the next in the configured order: unknown, the reader's levels, known, unknown. */
  cycle(span: HTMLElement): Promise<void>;
  /** Set a word span's level, as a tap does (the definition popup's status control). */
  setLevel(span: HTMLElement, level: Level): Promise<void>;
  /** Set a word span's level and remember it as the last grade. */
  grade(span: HTMLElement, level: Level): Promise<void>;
  /** Review movement that crosses into the neighbouring section at either end and continues there. */
  reviewMove(move: ReviewMove): Promise<void>;
  startReview(): boolean;
  /**
   * The word after (dir 1) or before (dir -1) `from` that review would stop
   * at, in the part (chapter) that holds `from`, and whether it is on screen.
   * Null at the part's end, or when `from` is not a word of the shown section.
   */
  wordBeside(from: HTMLElement, dir: 1 | -1): { span: HTMLElement; onScreen: boolean } | null;
}

/** Where to scroll once a section is shown. */
type Arrival = 'top' | 'bottom' | { fragment: string } | { fraction: number };

const SCREEN_OVERLAP_PX = 40;
/** The empty margin at the screen's left and right edges in vertical text. */
const VERTICAL_MARGIN_PX = 32;
/** How far one line of a mouse wheel scrolls vertical text. */
const WHEEL_LINE_PX = 40;
/** Scroll positions this close to an end count as at the end. */
const END_SLACK_PX = 5;
/** How many words after the binary search's result firstVisibleWord tries, to find one on screen. */
const FIRST_WORD_STEPS = 200;

/** Every configured level at 0. */
function noCounts(levels: LevelConfig): WordCounts {
  return Object.fromEntries(levels.map((level) => [level.id, 0]));
}

function tocSize(items: TocItem[]): number {
  return items.reduce((n, item) => n + 1 + tocSize(item.children), 0);
}

/**
 * What to call a spine section in the interface. A table of contents with
 * fewer entries than a fifth of the sections means the sections are not
 * chapters (a scanned book with one section per printed page, for example).
 */
export function sectionNoun(book: Book | null): 'chapter' | 'section' {
  return book && tocSize(book.toc) < book.sectionCount / 5 ? 'section' : 'chapter';
}

export function createReader({ vocabulary, onDefine, verticalText: verticalSetting, onReviewCrossed, textLengths, levels: levelSetting }: ReaderOptions): Reader {
  const levels = () => levelSetting?.value ?? DEFAULT_LEVELS;
  const book = signal<Book | null>(null);
  const sectionIndex = signal(0);
  const busy = signal(false);
  const counts = signal<WordCounts>(noCounts(levels()));
  const partLabel = signal<string | null>(null);
  const progress = signal<number | null>(null);
  const rtl = signal(false);
  const vertical = signal(false);
  const review = createReviewSession(() => vertical.value);

  let language = '';
  /** The reader's setting; the book decides whether it applies. */
  let verticalText = false;
  let shown: { section: Section; arrival: Arrival } | null = null;
  let mounted: { scroller: HTMLElement; host: HTMLElement; view: SectionView; start: HTMLElement; end: HTMLElement; startNext: HTMLElement; endPrevious: HTMLElement } | null = null;
  /** Bumped by every navigation, so a section that finishes loading late is dropped. */
  let navigation = 0;
  /** Per section of the open book: whether it has anything to read or look at. */
  let hasContentCache = new Map<number, Promise<boolean>>();
  /** Characters of text per section of the open book, once measured; the measuring in progress. */
  let sectionLengths: number[] | null = null;
  let measuring: AbortController | null = null;
  /** The word last tapped, where review starts. */
  let lastTapped: HTMLElement | null = null;
  /** The shown section's word spans in document order, and its parts as ranges of them; rebuilt with the spans. */
  let words: { spans: HTMLElement[]; parts: Part[] } = { spans: [], parts: [] };
  /** The part on screen, and the part review walks. */
  let partIndex = 0;
  let reviewPart = 0;

  function hasContent(b: Book, index: number): Promise<boolean> {
    let result = hasContentCache.get(index);
    if (!result) {
      const locale = language;
      result = b.textBlocks(index).then(async (blocks) => {
        if (blocks.some((block) => tokenize(block, locale).some((t) => t.isWord))) return true;
        // A page that is only a picture (a cover, a photo, a map) is worth stopping at.
        return /<(img|image|svg)\b/i.test((await b.section(index)).html);
      });
      hasContentCache.set(index, result);
    }
    return result;
  }

  /** The first section with words or pictures from index `from` on, in direction dir, or null. */
  async function sectionWithWords(from: number, dir: 1 | -1): Promise<number | null> {
    const b = book.value;
    if (!b) return null;
    for (let i = from; i >= 0 && i < b.sectionCount; i += dir) {
      if (await hasContent(b, i)) return i;
    }
    return null;
  }

  /** Load and show a section; returns whether it was shown (false when stale or when there is no target). */
  async function show(target: number | null | Promise<number | null>, arrival: Arrival): Promise<boolean> {
    const b = book.value;
    if (!b) return false;
    const token = ++navigation;
    busy.value = true;
    try {
      const index = await target;
      if (index === null || token !== navigation) return false;
      const section = await b.section(index);
      if (token !== navigation) return false;
      shown = { section, arrival };
      sectionIndex.value = index;
      render();
      return true;
    } finally {
      if (token === navigation) busy.value = false;
    }
  }

  /** Lay the host out top to bottom when the setting is on and the open book asks for it; the scroller then scrolls sideways. */
  function applyLayout(): void {
    vertical.value = verticalText && book.value?.vertical === true;
    if (!mounted) return;
    const { scroller, host } = mounted;
    // writing-mode on the scroller makes it scroll sideways from the right edge; the host and the shadow root inherit it.
    scroller.style.writingMode = vertical.value ? 'vertical-rl' : '';
    // Columns end short of the screen's edges, not cut off at them.
    scroller.style.left = scroller.style.right = vertical.value ? `${VERTICAL_MARGIN_PX}px` : '';
    if (vertical.value) host.dataset.writing = 'vertical-rl';
    else delete host.dataset.writing;
  }

  const axis = () => scrollAxis(vertical.value);

  function render(): void {
    if (mounted && shown) {
      const { view } = mounted;
      applyLayout();
      view.show(shown.section);
      // The book's language, so that a screen reader picks its voice and the browser its fonts and hyphenation.
      view.content.lang = language;
      highlightWords(view.content, language, (word) => vocabulary.level(language, word));
      const first = view.content.firstElementChild;
      rtl.value = first !== null && getComputedStyle(first).direction === 'rtl';
      // Before the position is set: the rows take their room at once (see hideBanners), so the text does not shift afterwards.
      void showBanners();
      scrollTo(shown.arrival);
      divide();
    }
    updateProgress();
  }

  function updateProgress(): void {
    const count = book.value?.sectionCount ?? 0;
    if (count === 0 || !sectionLengths) {
      progress.value = null;
      return;
    }
    const fraction = scrollFraction();
    progress.value = textProgress(sectionLengths, sectionIndex.value, fraction) ?? Math.min(1, (sectionIndex.value + fraction) / count);
  }

  /** Take the open book's section lengths from the store, or measure them in the background and keep them. */
  function measureText(b: Book): void {
    const saved = textLengths?.load(b);
    if (saved) {
      sectionLengths = saved;
      updateProgress();
      return;
    }
    const controller = new AbortController();
    measuring = controller;
    void measureSections(b, controller.signal).then((lengths) => {
      if (measuring === controller) measuring = null;
      if (!lengths || book.value !== b) return;
      sectionLengths = lengths;
      textLengths?.save(b, lengths);
      updateProgress();
    });
  }

  /** Find the shown section's words and parts, then the part on screen. */
  function divide(): void {
    const spans = mounted ? wordSpans(mounted.view.content) : [];
    const entries = mounted && book.value ? entriesIn(book.value.toc, sectionIndex.value) : [];
    words = { spans, parts: mounted ? sectionParts(mounted.view.content, spans, entries) : [] };
    partIndex = -1;
    updatePart();
  }

  /** The words of a part; all of the section's when it has no such part. */
  function partSpans(index: number): HTMLElement[] {
    const part = words.parts[index];
    return part ? words.spans.slice(part.from, part.to) : words.spans;
  }

  function partOf(span: HTMLElement | null): number {
    return span && words.parts.length > 1 ? partAt(words.parts, words.spans.indexOf(span)) : 0;
  }

  /** The part that holds the first word on screen. With no word on screen (a full-page picture) the part stays, or is the last one when every word is above the screen. */
  function partOnScreen(): number {
    if (words.parts.length <= 1) return 0;
    const first = firstVisibleWord(words.spans);
    if (first) return partOf(first);
    return words.spans.length > 0 ? words.parts.length - 1 : Math.max(0, partIndex);
  }

  /** Follow the first word on screen into its part; relabel and recount only when the part changed. */
  function updatePart(): void {
    const index = partOnScreen();
    if (index === partIndex) return;
    partIndex = index;
    partLabel.value = words.parts[index]?.label ?? null;
    countWords();
  }

  /** Review the first part from index `first` on, in direction dir, that has a word to review; false when none has. */
  function reviewFrom(first: number, dir: 1 | -1): boolean {
    for (let i = first; i >= 0 && i < Math.max(1, words.parts.length); i += dir) {
      if (!partSpans(i).some((span) => reviewable(span, review.includeKnown.value))) continue;
      reviewPart = i;
      return review.enter(() => partSpans(reviewPart), { from: dir === 1 ? 'start' : 'end' });
    }
    return false;
  }

  function countWords(): void {
    const config = untracked(levels);
    const next: Partial<Record<Level, number>> = { ...noCounts(config) };
    if (mounted) {
      for (const span of partSpans(partIndex)) {
        if (!isVocabularySpan(span)) continue;
        const shown = displayLevel(config, Number(span.dataset.level) || 0);
        next[shown] = (next[shown] ?? 0) + 1;
      }
    }
    counts.value = next;
  }

  function scrollTo(arrival: Arrival): void {
    if (!mounted) return;
    const { scroller, view } = mounted;
    const a = axis();
    if (arrival === 'top') a.setOffset(scroller, 0);
    else if (arrival === 'bottom') a.setOffset(scroller, a.range(scroller));
    else if ('fraction' in arrival) a.setOffset(scroller, arrival.fraction * a.range(scroller));
    else {
      const target = view.content.querySelector(`#${CSS.escape(arrival.fragment)}`);
      // 'start' is the start of the block direction: the top, or the right edge in vertical text.
      if (target) target.scrollIntoView?.({ block: 'start' });
      else a.setOffset(scroller, 0);
    }
  }

  /** Show the previous / next buttons when a section with words lies in their direction. */
  async function showBanners(): Promise<void> {
    if (!mounted) return;
    const { start, end, startNext, endPrevious } = mounted;
    hideBanners();
    const index = sectionIndex.value;
    const b = book.value;
    const noun = sectionNoun(b);
    // In vertical text and in right-to-left text the start banner is at the right end and the end banner at the left.
    const backward = vertical.value || rtl.value;
    start.textContent = endPrevious.textContent = backward ? `Previous ${noun} →` : `← Previous ${noun}`;
    end.textContent = startNext.textContent = backward ? `← Next ${noun}` : `Next ${noun} →`;
    const [previous, next] = await Promise.all([sectionWithWords(index - 1, -1), sectionWithWords(index + 1, 1)]);
    if (mounted?.start !== start || book.value !== b || sectionIndex.value !== index) return;
    start.hidden = endPrevious.hidden = previous === null;
    end.hidden = startNext.hidden = next === null;
    for (const row of [start.parentElement, end.parentElement]) if (row) row.hidden = previous === null && next === null;
  }

  /**
   * Hide the four buttons. While a section loads their rows keep their room (a hidden button is
   * only invisible, see book-theme.css), so the text does not shift under a restored position
   * when the buttons appear; with no book open the rows go too.
   */
  function hideBanners(rows = false): void {
    if (!mounted) return;
    const { start, end, startNext, endPrevious } = mounted;
    for (const button of [start, end, startNext, endPrevious]) {
      button.hidden = true;
      if (button.parentElement) button.parentElement.hidden = rows;
    }
  }

  /** Whether any part of the span is inside the scroller's box. */
  function onScreen(span: HTMLElement): boolean {
    if (!mounted) return false;
    const box = mounted.scroller.getBoundingClientRect();
    // Nothing is laid out (a hidden page): every word counts as on screen.
    if (box.width === 0 && box.height === 0) return true;
    const rect = span.getBoundingClientRect();
    // A word with no box (display: none) is nowhere.
    if (rect.width === 0 && rect.height === 0) return false;
    return rect.bottom > box.top && rect.top < box.bottom && rect.right > box.left && rect.left < box.right;
  }

  /**
   * The first word on screen, or null when there is none. Words mostly
   * follow each other along the scroll axis, so a binary search finds the
   * first word not wholly before the visible part without measuring every
   * word. Columns, floats and tables can put a later word higher up, so the
   * search may land on a word off screen: from there the first word on
   * screen is looked for, at most FIRST_WORD_STEPS words on; failing that
   * the search's word is taken.
   */
  function firstVisibleWord(spans = mounted ? wordSpans(mounted.view.content) : []): HTMLElement | null {
    if (!mounted) return null;
    const box = mounted.scroller.getBoundingClientRect();
    // Nothing is laid out (a hidden page): every word counts as on screen, as in onScreen.
    if (box.width === 0 && box.height === 0) return spans[0] ?? null;
    const before = (span: HTMLElement) => {
      const rect = span.getBoundingClientRect();
      return vertical.value ? rect.left >= box.right : rect.bottom <= box.top;
    };
    let low = 0;
    let high = spans.length;
    while (low < high) {
      const middle = (low + high) >> 1;
      if (before(spans[middle]!)) low = middle + 1;
      else high = middle;
    }
    for (let i = low; i < Math.min(spans.length, low + FIRST_WORD_STEPS); i++) {
      if (onScreen(spans[i]!)) return spans[i]!;
    }
    return spans[low] ?? null;
  }

  function scrollFraction(): number {
    if (!mounted) return shown && typeof shown.arrival === 'object' && 'fraction' in shown.arrival ? shown.arrival.fraction : 0;
    const a = axis();
    const range = a.range(mounted.scroller);
    return range > 0 ? Math.min(1, a.offset(mounted.scroller) / range) : 0;
  }

  async function setLevel(span: HTMLElement, level: Level): Promise<void> {
    const word = span.dataset.word;
    if (word) await vocabulary.set(language, [{ word, level }]);
  }

  function followLink(href: string): void {
    const b = book.value;
    if (!b) return;
    const location = b.resolve(href, sectionIndex.value);
    if (location) void reader.goTo(location);
    else if (/^https?:/i.test(href)) window.open(href, '_blank', 'noopener');
  }

  function banner(doc: Document, className: string, onClick: () => void): HTMLElement {
    const button = doc.createElement('button');
    button.type = 'button';
    button.className = `hl-banner ${className}`;
    button.hidden = true;
    // Out of the Tab order: Shift+Tab from the text would jump to the chapter's end. Paging and the arrows reach the next chapter.
    button.tabIndex = -1;
    button.addEventListener('click', onClick);
    return button;
  }

  const reader: Reader = {
    book,
    sectionIndex,
    busy,
    counts,
    partLabel,
    progress,
    rtl,
    vertical,
    review,

    mount({ scroller, host }) {
      const view = createSectionView(host);
      const doc = host.ownerDocument;
      const start = banner(doc, 'hl-start-banner', () => void reader.previousSection());
      const end = banner(doc, 'hl-end-banner', () => void reader.nextSection());
      // Both buttons above the text and both below it, each pair in a row.
      const startNext = banner(doc, 'hl-start-next', () => void reader.nextSection());
      const endPrevious = banner(doc, 'hl-end-previous', () => void reader.previousSection());
      const row = (className: string, ...buttons: HTMLElement[]): HTMLElement => {
        const div = doc.createElement('div');
        div.className = `hl-banner-row ${className}`;
        div.hidden = true;
        div.append(...buttons);
        return div;
      };
      view.content.before(row('hl-banner-row-start', start, startNext));
      view.content.after(row('hl-banner-row-end', endPrevious, end));
      mounted = { scroller, host, view, start, end, startNext, endPrevious };

      const stopGestures = listenForWordGestures(view.content, {
        onTap: (span) => {
          // A name or a grammar word has no status to change; a long press still defines it.
          if (!isVocabularySpan(span)) return;
          lastTapped = span;
          void reader.cycle(span);
        },
        onDefine,
        // The edge the text runs towards pages forward.
        onEdgeTap: (edge) => void (edge === forwardEdge(rtl.value, vertical.value) ? reader.pageForward() : reader.pageBack()),
        onLink: followLink,
      }, () => scroller.getBoundingClientRect());
      // Progress follows scrolling at most once per frame.
      let frame = 0;
      // Vertical text is measured from its right edge, the browser's scroll position from the left one. When the
      // scroller's height changes (the review buttons appear), the columns reflow, the text gets wider, and the
      // browser keeps the distance to the left edge: the view lands thousands of pixels from where it was. The
      // offset before the change is put back, and the word in focus is brought into view again.
      let lastOffset = 0;
      const resized =
        typeof ResizeObserver === 'undefined'
          ? null
          : new ResizeObserver(() => {
              if (!vertical.value) return;
              axis().setOffset(scroller, lastOffset);
              review.focused()?.scrollIntoView?.({ block: 'center' });
            });
      resized?.observe(scroller);
      const onScroll = () => {
        lastOffset = axis().offset(scroller);
        frame ||= requestAnimationFrame(() => {
          frame = 0;
          updateProgress();
          updatePart();
        });
      };
      scroller.addEventListener('scroll', onScroll, { passive: true });
      // A mouse wheel turns downwards; vertical text scrolls sideways, so the wheel pages it forward to the left.
      const onWheel = (event: WheelEvent) => {
        if (!vertical.value || event.ctrlKey || Math.abs(event.deltaY) <= Math.abs(event.deltaX)) return;
        event.preventDefault();
        const unit = event.deltaMode === 1 ? WHEEL_LINE_PX : event.deltaMode === 2 ? axis().screen(scroller) : 1;
        axis().scrollBy(scroller, event.deltaY * unit);
      };
      scroller.addEventListener('wheel', onWheel, { passive: false });
      const unsubscribe = vocabulary.subscribe((change) => {
        if (change.language !== language || !mounted) return;
        paintLevels(mounted.view.content, change.entries);
        countWords();
      });
      render();

      return () => {
        if (shown) shown.arrival = { fraction: scrollFraction() };
        scroller.removeEventListener('scroll', onScroll);
        resized?.disconnect();
        scroller.removeEventListener('wheel', onWheel);
        scroller.style.writingMode = scroller.style.left = scroller.style.right = '';
        delete host.dataset.writing;
        cancelAnimationFrame(frame);
        stopGestures();
        unsubscribe();
        review.exit();
        start.remove();
        end.remove();
        view.clear();
        mounted = null;
        lastTapped = null;
        words = { spans: [], parts: [] };
      };
    },

    async open(newBook, newLanguage, at) {
      if (book.value && book.value !== newBook) reader.close();
      batch(() => {
        book.value = newBook;
        sectionIndex.value = 0;
        // Loading already: the scroll position is not this book's yet.
        busy.value = true;
      });
      language = newLanguage;
      hasContentCache = new Map();
      lastTapped = null;
      measuring?.abort();
      measuring = null;
      sectionLengths = null;
      if (at) await show(at.sectionIndex, { fraction: at.scrollFraction });
      else await show(sectionWithWords(0, 1).then((index) => index ?? 0), 'top');
      // Measured after the book is shown, so that the first section is not kept waiting.
      if (book.value === newBook && !sectionLengths && !measuring) measureText(newBook);
    },

    close() {
      review.exit();
      navigation++;
      measuring?.abort();
      measuring = null;
      sectionLengths = null;
      book.value?.close();
      shown = null;
      lastTapped = null;
      mounted?.view.clear();
      hideBanners(true);
      words = { spans: [], parts: [] };
      partIndex = 0;
      batch(() => {
        book.value = null;
        sectionIndex.value = 0;
        busy.value = false;
        counts.value = noCounts(untracked(levels));
        partLabel.value = null;
        progress.value = null;
        rtl.value = false;
        applyLayout();
      });
    },

    setLanguage(newLanguage) {
      language = newLanguage;
      hasContentCache = new Map();
      if (!mounted || !shown) return;
      // The spans are replaced, so a focused word or a remembered tap would point at nothing.
      review.exit();
      lastTapped = null;
      const { content } = mounted.view;
      content.lang = language;
      unwrapWords(content);
      highlightWords(content, language, (word) => vocabulary.level(language, word));
      divide();
      void showBanners();
    },

    setVerticalText(on) {
      if (on === verticalText) return;
      // A book that does not ask for vertical text keeps its layout and its place.
      if ((on && book.value?.vertical === true) === vertical.value) {
        verticalText = on;
        return;
      }
      const fraction = scrollFraction();
      // The same fraction of a chapter is a different place once the lines run the other way, so the first word on screen is kept in view.
      const anchor = firstVisibleWord();
      verticalText = on;
      applyLayout();
      if (!mounted || !shown) return;
      if (anchor?.scrollIntoView) anchor.scrollIntoView({ block: 'start' });
      else scrollTo({ fraction });
      void showBanners();
      updateProgress();
      updatePart();
    },

    async goTo({ sectionIndex: index, fragment }) {
      if (shown && mounted && index === sectionIndex.value && !busy.value) {
        scrollTo(fragment ? { fragment } : 'top');
        return;
      }
      await show(index, fragment ? { fragment } : 'top');
    },

    async nextSection() {
      await show(sectionWithWords(sectionIndex.value + 1, 1), 'top');
    },

    async previousSection() {
      await show(sectionWithWords(sectionIndex.value - 1, -1), 'bottom');
    },

    async pageForward() {
      const scroller = mounted?.scroller;
      const a = axis();
      if (scroller && a.offset(scroller) < a.range(scroller) - END_SLACK_PX) {
        a.scrollBy(scroller, a.screen(scroller) - SCREEN_OVERLAP_PX, smoothScroll());
      } else {
        await reader.nextSection();
      }
    },

    async pageBack() {
      const scroller = mounted?.scroller;
      const a = axis();
      if (scroller && a.offset(scroller) > END_SLACK_PX) {
        a.scrollBy(scroller, -(a.screen(scroller) - SCREEN_OVERLAP_PX), smoothScroll());
      } else {
        await reader.previousSection();
      }
    },

    position() {
      return { sectionIndex: sectionIndex.value, scrollFraction: scrollFraction() };
    },

    async markSectionKnown() {
      if (!mounted) return { previous: [], kept: 0 };
      updatePart();
      const unknown = new Set<string>();
      const kept = new Set<string>();
      for (const span of partSpans(partIndex)) {
        const word = span.dataset.word;
        if (!word || !isVocabularySpan(span)) continue;
        const level = Number(span.dataset.level) || UNKNOWN;
        // Only words never given a level: one at any of the reader's levels stays, even one shown as unknown.
        if (level === UNKNOWN) unknown.add(word);
        else if (level !== KNOWN) kept.add(word);
      }
      const previous = unknown.size === 0 ? [] : await vocabulary.set(language, [...unknown].map((word) => ({ word, level: KNOWN })));
      return { previous, kept: kept.size };
    },

    cycle(span) {
      return setLevel(span, nextLevel(levels(), Number(span.dataset.level) || 0));
    },

    setLevel,

    grade(span, level) {
      review.lastGrade = level;
      return setLevel(span, level);
    },

    async reviewMove(move) {
      if (!review.active.value) return;
      const result = review.move(move);
      if (result === 'moved') return;
      // On to the next part of this section with a word to review, then into the neighbouring section.
      const dir = result === 'end' ? 1 : -1;
      const crossed = () => onReviewCrossed?.(words.parts[reviewPart]?.label ?? null, dir);
      if (reviewFrom(reviewPart + dir, dir)) return crossed();
      const shownNow =
        dir === 1
          ? await show(sectionWithWords(sectionIndex.value + 1, 1), 'top')
          : await show(sectionWithWords(sectionIndex.value - 1, -1), 'bottom');
      if (!shownNow || !mounted) return;
      if (reviewFrom(dir === 1 ? 0 : words.parts.length - 1, dir)) crossed();
      else review.exit();
    },

    startReview() {
      if (!mounted) return false;
      // Start where the reader is: at the word they last tapped if it is still on screen, else at the first word on screen.
      // Review stays in the part (chapter) that holds that word, then goes on to the next (see reviewMove).
      const tapped = lastTapped && onScreen(lastTapped) ? lastTapped : null;
      const near = tapped ?? firstVisibleWord(words.spans);
      reviewPart = partOf(near);
      return review.enter(() => partSpans(reviewPart), { near });
    },

    wordBeside(from, dir) {
      const at = words.spans.indexOf(from);
      if (at < 0) return null;
      const part = words.parts.length > 1 ? words.parts[partAt(words.parts, at)] : undefined;
      const first = part?.from ?? 0;
      const end = part?.to ?? words.spans.length;
      for (let i = at + dir; i >= first && i < end; i += dir) {
        const span = words.spans[i]!;
        if (reviewable(span, review.includeKnown.value)) return { span, onScreen: onScreen(span) };
      }
      return null;
    },
  };
  // Another configuration shows some words as another level: the counts follow.
  if (levelSetting) {
    effect(() => {
      void levelSetting.value;
      untracked(countWords);
    });
  }
  if (verticalSetting) {
    effect(() => {
      const on = verticalSetting.value;
      untracked(() => reader.setVerticalText(on));
    });
  }
  return reader;
}
