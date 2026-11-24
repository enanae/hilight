/**
 * The reader: shows the open book one spine section at a time in a host
 * element inside a scroll container, keeps the word colours in step with the
 * vocabulary, and turns gestures and commands into navigation and grades.
 */
import { batch, signal, type ReadonlySignal } from '@preact/signals-core';
import { tokenize } from '../text/tokenizer';
import { KNOWN, type Book, type BookLocation, type Level, type Section, type TocItem, type WordLevel } from '../types';
import type { Vocabulary } from '../vocab/vocabulary';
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
  readonly review: ReviewSession;

  /** Attach to the page; call once the elements exist. Returns a detach function. */
  mount(elements: ReaderElements): () => void;
  open(book: Book, language: string, at?: { sectionIndex: number; scrollFraction: number }): Promise<void>;
  /** Close the book (book.close()) and end review. */
  close(): void;
  /** Re-highlight the shown section in another language. */
  setLanguage(language: string): void;
  goTo(location: BookLocation): Promise<void>;
  nextSection(): Promise<void>;
  previousSection(): Promise<void>;
  /** Scroll one screen (with 40 px overlap), or move to the next / previous section at the end. */
  pageForward(): Promise<void>;
  pageBack(): Promise<void>;
  /** Where the reader is, for saving: section and scroll position as a fraction 0..1. */
  position(): { sectionIndex: number; scrollFraction: number };
  /** Set every word of the shown section that is not known to known. Returns what vocabulary.set returned (for undo). */
  markSectionKnown(): Promise<WordLevel[]>;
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

export function createReader({ vocabulary, onDefine }: ReaderOptions): Reader {
  const book = signal<Book | null>(null);
  const sectionIndex = signal(0);
  const busy = signal(false);
  const counts = signal<WordCounts>(NO_COUNTS);
  const progress = signal(0);
  const rtl = signal(false);
  const review = createReviewSession();

  let language = '';
  let shown: { section: Section; arrival: Arrival } | null = null;
  let mounted: { scroller: HTMLElement; view: SectionView; start: HTMLElement; end: HTMLElement } | null = null;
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

  function render(): void {
    if (mounted && shown) {
      const { view } = mounted;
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
    if (arrival === 'top') scroller.scrollTop = 0;
    else if (arrival === 'bottom') scroller.scrollTop = scroller.scrollHeight;
    else if ('fraction' in arrival) scroller.scrollTop = arrival.fraction * (scroller.scrollHeight - scroller.clientHeight);
    else {
      const target = view.content.querySelector(`#${CSS.escape(arrival.fragment)}`);
      if (target) target.scrollIntoView?.({ block: 'start' });
      else scroller.scrollTop = 0;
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
    start.textContent = `← Previous ${noun}`;
    end.textContent = `Next ${noun} →`;
    const [previous, next] = await Promise.all([sectionWithWords(index - 1, -1), sectionWithWords(index + 1, 1)]);
    if (mounted?.start !== start || book.value !== b || sectionIndex.value !== index) return;
    start.hidden = previous === null;
    end.hidden = next === null;
  }

  function scrollFraction(): number {
    if (!mounted) return shown && typeof shown.arrival === 'object' && 'fraction' in shown.arrival ? shown.arrival.fraction : 0;
    const { scrollTop, scrollHeight, clientHeight } = mounted.scroller;
    const range = scrollHeight - clientHeight;
    return range > 0 ? Math.min(1, scrollTop / range) : 0;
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
    review,

    mount({ scroller, host }) {
      const view = createSectionView(host);
      const doc = host.ownerDocument;
      const start = banner(doc, 'hl-start-banner', () => void reader.previousSection());
      const end = banner(doc, 'hl-end-banner', () => void reader.nextSection());
      view.content.before(start);
      view.content.after(end);
      mounted = { scroller, view, start, end };

      const stopGestures = listenForWordGestures(view.content, {
        onTap: (span) => {
          lastTapped = span;
          void reader.cycle(span);
        },
        onDefine,
        // The edge the text runs towards pages forward.
        onEdgeTap: (edge) => void (edge === (rtl.value ? 'left' : 'right') ? reader.pageForward() : reader.pageBack()),
        onLink: followLink,
      });
      // Progress follows scrolling at most once per frame.
      let frame = 0;
      const onScroll = () => {
        frame ||= requestAnimationFrame(() => {
          frame = 0;
          updateProgress();
        });
      };
      scroller.addEventListener('scroll', onScroll, { passive: true });
      const unsubscribe = vocabulary.subscribe((change) => {
        if (change.language !== language || !mounted) return;
        paintLevels(mounted.view.content, change.entries);
        countWords();
      });
      render();

      return () => {
        if (shown) shown.arrival = { fraction: scrollFraction() };
        scroller.removeEventListener('scroll', onScroll);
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
      if (scroller && scroller.scrollTop + scroller.clientHeight < scroller.scrollHeight - END_SLACK_PX) {
        scroller.scrollBy({ top: scroller.clientHeight - SCREEN_OVERLAP_PX, behavior: 'smooth' });
      } else {
        await reader.nextSection();
      }
    },

    async pageBack() {
      const scroller = mounted?.scroller;
      if (scroller && scroller.scrollTop > END_SLACK_PX) {
        scroller.scrollBy({ top: -(scroller.clientHeight - SCREEN_OVERLAP_PX), behavior: 'smooth' });
      } else {
        await reader.previousSection();
      }
    },

    position() {
      return { sectionIndex: sectionIndex.value, scrollFraction: scrollFraction() };
    },

    async markSectionKnown() {
      if (!mounted) return [];
      const words = new Set<string>();
      for (const span of wordSpans(mounted.view.content)) {
        if (span.dataset.word && span.dataset.level !== String(KNOWN)) words.add(span.dataset.word);
      }
      if (words.size === 0) return [];
      return vocabulary.set(language, [...words].map((word) => ({ word, level: KNOWN })));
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
      return review.enter(mounted.view.content, { near: lastTapped });
    },
  };
  return reader;
}
