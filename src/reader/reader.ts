/**
 * The reader: shows the open book one spine section at a time in a host
 * element inside a scroll container, keeps the word colours in step with the
 * vocabulary, and turns gestures and commands into navigation and grades.
 */
import { batch, effect, signal, untracked, type ReadonlySignal } from '@preact/signals-core';
import { tokenize } from '../text/tokenizer';
import { KNOWN, type Book, type BookLocation, type Level, type Section, type TocItem, type WordLevel } from '../types';
import type { Vocabulary } from '../vocab/vocabulary';
import { forwardEdge, scrollAxis } from './axis';
import { listenForWordGestures } from './gestures';
import { highlightWords, paintLevels, unwrapWords, wordSpans } from './highlighter';
import { createReviewSession, type ReviewMove, type ReviewSession } from './review';
import { createSectionView, type SectionView } from './section-view';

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
}

export interface WordCounts {
  unknown: number;
  learning: number;
  known: number;
}

export interface Reader {
  readonly book: ReadonlySignal<Book | null>;
  readonly sectionIndex: ReadonlySignal<number>;
  /** A section is being loaded. */
  readonly busy: ReadonlySignal<boolean>;
  /** Word spans in the shown section, by level. */
  readonly counts: ReadonlySignal<WordCounts>;
  /** How far through the book the reader is, 0..1: section index plus scroll position, every section weighted equally. */
  readonly progress: ReadonlySignal<number>;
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
  /** Set every unknown word of the shown section to known; learning words stay. Returns the previous levels (for undo) and how many learning words were left alone. */
  markSectionKnown(): Promise<{ previous: WordLevel[]; kept: number }>;
  /** Cycle a word span's level: 0, 1, 2, 0. */
  cycle(span: HTMLElement): Promise<void>;
  /** Set a word span's level and remember it as the last grade. */
  grade(span: HTMLElement, level: Level): Promise<void>;
  /** Review movement that crosses into the neighbouring section at either end and continues there. */
  reviewMove(move: ReviewMove): Promise<void>;
  startReview(): boolean;
}

/** Where to scroll once a section is shown. */
type Arrival = 'top' | 'bottom' | { fragment: string } | { fraction: number };

const SCREEN_OVERLAP_PX = 40;
/** How far one line of a mouse wheel scrolls vertical text. */
const WHEEL_LINE_PX = 40;
/** Scroll positions this close to an end count as at the end. */
const END_SLACK_PX = 5;
const NO_COUNTS: WordCounts = { unknown: 0, learning: 0, known: 0 };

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

export function createReader({ vocabulary, onDefine, verticalText: verticalSetting }: ReaderOptions): Reader {
  const book = signal<Book | null>(null);
  const sectionIndex = signal(0);
  const busy = signal(false);
  const counts = signal<WordCounts>(NO_COUNTS);
  const progress = signal(0);
  const rtl = signal(false);
  const vertical = signal(false);
  const review = createReviewSession(() => vertical.value);

  let language = '';
  /** The reader's setting; the book decides whether it applies. */
  let verticalText = false;
  let shown: { section: Section; arrival: Arrival } | null = null;
  let mounted: { scroller: HTMLElement; host: HTMLElement; view: SectionView; start: HTMLElement; end: HTMLElement } | null = null;
  /** Bumped by every navigation, so a section that finishes loading late is dropped. */
  let navigation = 0;
  /** Per section of the open book: whether it has anything to read or look at. */
  let hasContentCache = new Map<number, Promise<boolean>>();
  /** The word last tapped, where review starts. */
  let lastTapped: HTMLElement | null = null;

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
    if (vertical.value) host.dataset.writing = 'vertical-rl';
    else delete host.dataset.writing;
  }

  const axis = () => scrollAxis(vertical.value);

  function render(): void {
    if (mounted && shown) {
      const { view } = mounted;
      applyLayout();
      view.show(shown.section);
      highlightWords(view.content, language, (word) => vocabulary.level(language, word));
      const first = view.content.firstElementChild;
      rtl.value = first !== null && getComputedStyle(first).direction === 'rtl';
      countWords();
      scrollTo(shown.arrival);
      void showBanners();
    }
    updateProgress();
  }

  function updateProgress(): void {
    const count = book.value?.sectionCount ?? 0;
    progress.value = count > 0 ? Math.min(1, (sectionIndex.value + scrollFraction()) / count) : 0;
  }

  function countWords(): void {
    const next = { ...NO_COUNTS };
    if (mounted) {
      for (const span of wordSpans(mounted.view.content)) {
        if (span.dataset.level === '1') next.learning++;
        else if (span.dataset.level === String(KNOWN)) next.known++;
        else next.unknown++;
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
    const { start, end } = mounted;
    start.hidden = end.hidden = true;
    const index = sectionIndex.value;
    const b = book.value;
    const noun = sectionNoun(b);
    // In vertical text and in right-to-left text the start banner is at the right end and the end banner at the left.
    const backward = vertical.value || rtl.value;
    start.textContent = backward ? `Previous ${noun} →` : `← Previous ${noun}`;
    end.textContent = backward ? `← Next ${noun}` : `Next ${noun} →`;
    const [previous, next] = await Promise.all([sectionWithWords(index - 1, -1), sectionWithWords(index + 1, 1)]);
    if (mounted?.start !== start || book.value !== b || sectionIndex.value !== index) return;
    start.hidden = previous === null;
    end.hidden = next === null;
  }

  /** Whether any part of the span is inside the scroller's box. */
  function onScreen(span: HTMLElement): boolean {
    if (!mounted) return false;
    const box = mounted.scroller.getBoundingClientRect();
    // Nothing is laid out (a hidden page): every word counts as on screen.
    if (box.width === 0 && box.height === 0) return true;
    const rect = span.getBoundingClientRect();
    return rect.bottom > box.top && rect.top < box.bottom && rect.right > box.left && rect.left < box.right;
  }

  /**
   * The first word that is not wholly before the visible part of the section,
   * or null when there is none. Words follow each other along the scroll
   * axis, so a binary search finds it without measuring every word.
   */
  function firstVisibleWord(): HTMLElement | null {
    if (!mounted) return null;
    const spans = wordSpans(mounted.view.content);
    const box = mounted.scroller.getBoundingClientRect();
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
    button.className = className;
    button.hidden = true;
    button.addEventListener('click', onClick);
    return button;
  }

  const reader: Reader = {
    book,
    sectionIndex,
    busy,
    counts,
    progress,
    rtl,
    vertical,
    review,

    mount({ scroller, host }) {
      const view = createSectionView(host);
      const doc = host.ownerDocument;
      const start = banner(doc, 'hl-start-banner', () => void reader.previousSection());
      const end = banner(doc, 'hl-end-banner', () => void reader.nextSection());
      view.content.before(start);
      view.content.after(end);
      mounted = { scroller, host, view, start, end };

      const stopGestures = listenForWordGestures(view.content, {
        onTap: (span) => {
          lastTapped = span;
          void reader.cycle(span);
        },
        onDefine,
        // The edge the text runs towards pages forward.
        onEdgeTap: (edge) => void (edge === forwardEdge(rtl.value, vertical.value) ? reader.pageForward() : reader.pageBack()),
        onLink: followLink,
      });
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
        scroller.style.writingMode = '';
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
      };
    },

    async open(newBook, newLanguage, at) {
      if (book.value && book.value !== newBook) reader.close();
      batch(() => {
        book.value = newBook;
        sectionIndex.value = 0;
      });
      language = newLanguage;
      hasContentCache = new Map();
      lastTapped = null;
      if (at) await show(at.sectionIndex, { fraction: at.scrollFraction });
      else await show(sectionWithWords(0, 1).then((index) => index ?? 0), 'top');
    },

    close() {
      review.exit();
      navigation++;
      book.value?.close();
      shown = null;
      lastTapped = null;
      mounted?.view.clear();
      if (mounted) mounted.start.hidden = mounted.end.hidden = true;
      batch(() => {
        book.value = null;
        sectionIndex.value = 0;
        busy.value = false;
        counts.value = NO_COUNTS;
        progress.value = 0;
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
      unwrapWords(content);
      highlightWords(content, language, (word) => vocabulary.level(language, word));
      countWords();
      void showBanners();
    },

    setVerticalText(on) {
      if (on === verticalText) return;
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
        a.scrollBy(scroller, a.screen(scroller) - SCREEN_OVERLAP_PX, 'smooth');
      } else {
        await reader.nextSection();
      }
    },

    async pageBack() {
      const scroller = mounted?.scroller;
      const a = axis();
      if (scroller && a.offset(scroller) > END_SLACK_PX) {
        a.scrollBy(scroller, -(a.screen(scroller) - SCREEN_OVERLAP_PX), 'smooth');
      } else {
        await reader.previousSection();
      }
    },

    position() {
      return { sectionIndex: sectionIndex.value, scrollFraction: scrollFraction() };
    },

    async markSectionKnown() {
      if (!mounted) return { previous: [], kept: 0 };
      const unknown = new Set<string>();
      const learning = new Set<string>();
      for (const span of wordSpans(mounted.view.content)) {
        const word = span.dataset.word;
        if (!word) continue;
        if (span.dataset.level === '1') learning.add(word);
        else if (span.dataset.level !== String(KNOWN)) unknown.add(word);
      }
      const previous = unknown.size === 0 ? [] : await vocabulary.set(language, [...unknown].map((word) => ({ word, level: KNOWN })));
      return { previous, kept: learning.size };
    },

    cycle(span) {
      return setLevel(span, ((Number(span.dataset.level) + 1) % 3) as Level);
    },

    grade(span, level) {
      review.lastGrade = level;
      return setLevel(span, level);
    },

    async reviewMove(move) {
      if (!review.active.value) return;
      const result = review.move(move);
      if (result === 'moved') return;
      const shownNow =
        result === 'end'
          ? await show(sectionWithWords(sectionIndex.value + 1, 1), 'top')
          : await show(sectionWithWords(sectionIndex.value - 1, -1), 'bottom');
      if (shownNow && mounted) review.enter(mounted.view.content, { from: result === 'end' ? 'start' : 'end' });
    },

    startReview() {
      if (!mounted) return false;
      // Start where the reader is: at the word they last tapped if it is still on screen, else at the first word on screen.
      const tapped = lastTapped && onScreen(lastTapped) ? lastTapped : null;
      return review.enter(mounted.view.content, { near: tapped ?? firstVisibleWord() });
    },
  };
  if (verticalSetting) {
    effect(() => {
      const on = verticalSetting.value;
      untracked(() => reader.setVerticalText(on));
    });
  }
  return reader;
}
