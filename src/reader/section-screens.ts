/**
 * How much of the book fits on a screen at the reader's layout: the characters a screen holds, the screens each section
 * fills, and the screens left in the one shown. Moved out of createReader as it was (23 Dec 2026).
 */
import { signal } from '@preact/signals-core';
import type { Book } from '../types';
import { whenIdle } from '../browser-turns';
import { topOf } from './far-text';
import { guessedText, paragraphText } from './guessed-text';
import { paragraphsLaid } from './late-layout';
import { oncePerTask } from './once-per-task';
import { createPageMeasure } from './page-measure';
import type { SectionView } from './section-view';
import type { VerticalPages } from './vertical-pages';

/** The fewest screens a section fills for its text to be measured by (see charsPerScreen). */
const MEASURED_SCREENS = 2;
/**
 * The part of a screen full of letters from edge to edge that a story fills: the ends of its paragraphs and the space
 * between them stay empty. Measured on the Spanish free book, on a phone and a computer: 0.5 to 0.75 in stories of three
 * screens or more.
 */
const FILLED = 0.7;

/** `run` once the browser is idle; asked again before then, it still runs once. */
function onceIdle(run: () => void): () => void {
  let pending = false;
  return () => {
    if (pending) return;
    pending = true;
    void whenIdle().then(() => {
      pending = false;
      run();
    });
  };
}


/**
 * How many characters fill a screen in the section shown, and over how many screens it was measured: on the paragraphs
 * drawn (guessed-text.ts), or on the whole text drawn in a book with its text in no paragraphs. Null when there is
 * too little text, or a short section's headings and white space would make too large a share of it. Taken once the
 * browser is idle, never inside a render: it reads every paragraph's size, and in a render while a long section was
 * being laid out it forced the whole section's style and layout at once (over a second at 4x slower, mid-scroll).
 */
function perScreenMeasure(content: HTMLElement, scroller: HTMLElement, chars: number, total: number): { perScreen: number; screens: number } | null {
  const screen = scroller.getBoundingClientRect().height;
  if (chars <= 0 || total <= 0 || screen <= 0) return null;
  const text = paragraphText(content);
  const inParagraphs = text.drawn.chars + text.guessed.chars + text.charsOffPage >= total / 2;
  const drawnChars = inParagraphs ? text.drawn.chars : total - text.guessed.chars;
  const screens = (inParagraphs ? text.drawn.height : content.getBoundingClientRect().height - text.guessed.height) / screen;
  return drawnChars > 0 && screens >= MEASURED_SCREENS ? { perScreen: (drawnChars * chars) / total / screens, screens } : null;
}

/**
 * How many characters fill a screen, from the size of the letters, for a section too short to be measured: counted over
 * no screens, so that any measure replaces it. Until 28 Dec 2026 a printed page of 1,500 characters was taken: on a phone
 * Contents said "2 pages" of a story, and the bottom bar "4 pages left" on its first screen (heuristic walkthrough).
 */
function shortTextMeasure(content: HTMLElement, scroller: HTMLElement, chars: number, total: number): { perScreen: number; screens: number } | null {
  const paragraph = [...content.querySelectorAll('p')].find((p) => p.textContent.trim() !== '');
  const canvas = document.createElement('canvas').getContext('2d');
  if (!paragraph || !canvas) return null;
  const { font, lineHeight } = getComputedStyle(paragraph);
  canvas.font = font;
  const letter = canvas.measureText(paragraph.textContent).width / paragraph.textContent.length;
  const perScreen = (FILLED * (paragraph.clientWidth / letter) * (scroller.clientHeight / parseFloat(lineHeight)) * chars) / total;
  return Number.isFinite(perScreen) && perScreen > 0 ? { perScreen, screens: 0 } : null;
}

/** What the screen measures need from the reader around them. */
export interface ScreensHost {
  book(): Book | null;
  sectionIndex(): number;
  /** The page of the section shown, while there is one. */
  shown(): { scroller: HTMLElement; view: SectionView } | null;
  /** Whether a section is to be shown (it may still be loading). */
  hasSection(): boolean;
  busy(): boolean;
  marking(): boolean;
  vertical(): boolean;
  /** Whole pages of vertical text on a phone, while shown. */
  pages(): VerticalPages | null;
  /** Characters of text in the shown section, once measured, else 0. */
  sectionLength(): number;
  /** Characters of text in the shown section's marked words, else 0. */
  markedTotal(): number;
  /** The start of the part after the one on screen, or null. */
  nextPartStart(): Element | null;
}

export type SectionScreens = ReturnType<typeof createSectionScreens>;

export function createSectionScreens(host: ScreensHost) {
  /** The measure of charsPerScreen kept for the open book at the layout on screen. */
  const pageMeasure = createPageMeasure(() => host.book(), () => (host.shown() ? layoutNow() : null));
  /** Bumped when charsPerScreen is measured, once idle (perScreenMeasure): what counts pages works them out again. */
  const pageMeasured = signal(0);
  const measurePageLater = onceIdle(() => {
    const mounted = host.shown();
    if (!mounted || !host.hasSection() || host.busy() || host.marking() || host.vertical() || pageMeasure.settled()) return;
    const text = [mounted.view.content, mounted.scroller, host.sectionLength(), host.markedTotal()] as const;
    const taken = perScreenMeasure(...text) ?? shortTextMeasure(...text);
    if (taken && pageMeasure.keep(taken.perScreen, taken.screens)) pageMeasured.value++;
  });

  /** What a page's length depends on, besides the book: the reader's screen, text size, line spacing and typeface. */
  const layoutNow = oncePerTask((): string => {
    const mounted = host.shown();
    if (!mounted) return '';
    const style = getComputedStyle(mounted.view.content);
    return [mounted.scroller.clientWidth, mounted.scroller.clientHeight, style.fontSize, style.lineHeight, style.fontFamily, host.vertical()].join('|');
  });

  /**
   * The height the paragraphs not drawn yet between from and to (pixels from the top of the window) would gain, drawn:
   * each counted by its characters at the measure kept (guessed-text.ts), less the height the browser guessed for it.
   */
  function guessedGain(from: number, to: number): number {
    const mounted = host.shown();
    if (!mounted || mounted.view.content.dataset.hlLong === undefined) return 0;
    const perScreen = charsPerScreen();
    const total = host.markedTotal();
    const chars = host.sectionLength();
    const screen = mounted.scroller.getBoundingClientRect().height;
    if (!perScreen || total <= 0 || chars <= 0) return 0;
    const guessed = guessedText(mounted.view.content, from, to);
    return ((guessed.chars * chars) / total / perScreen) * screen - guessed.height;
  }

  /** The screens each section shown filled, for the book at a layout (see sectionScreens). */
  let screensBySection: { book: Book; layout: string; screens: Map<number, number> } | null = null;

  /** The screens a section was measured to fill at this layout (measureSection), or null. */
  function keptScreens(index: number): number | null {
    const kept = screensBySection;
    return kept && kept.book === host.book() && kept.layout === layoutNow() ? (kept.screens.get(index) ?? null) : null;
  }

  /** What the shown section was measured at: taken again only when it changed, not at every scrolled frame (14 Dec). */
  let measuredAt: string | null = null;

  /** Note the screens the shown section fills, once its words are marked and its parts found. */
  function measureSection(): void {
    const mounted = host.shown();
    const b = host.book();
    if (!b || !mounted || !host.hasSection() || host.busy() || host.marking() || (host.vertical() && !host.pages())) return;
    const layout = layoutNow();
    if (!screensBySection || screensBySection.book !== b || screensBySection.layout !== layout) screensBySection = { book: b, layout, screens: new Map() };
    let screens: number;
    if (host.pages()) screens = host.pages()!.place().of;
    else {
      const at = [host.sectionIndex(), layout, mounted.view.content.getBoundingClientRect().height, paragraphsLaid(), host.markedTotal(), host.sectionLength(), charsPerScreen() ?? 0].join('|');
      if (at === measuredAt && screensBySection.screens.has(host.sectionIndex())) return;
      measuredAt = at;
      // From the top of what scrolls, as screensLeft counts from the screen: on the first, one screen fewer.
      const { scroller } = mounted;
      const box = scroller.getBoundingClientRect();
      const content = mounted.view.content.getBoundingClientRect();
      if (box.height <= 0) return;
      screens = (content.bottom - (box.top - scroller.scrollTop) + guessedGain(content.top, content.bottom)) / box.height;
    }
    screensBySection.screens.set(host.sectionIndex(), screens);
  }

  function charsPerScreen(): number | null {
    const mounted = host.shown();
    // Vertical text that turns whole pages (story VR7) is measured by its pages.
    if (host.pages() && mounted && host.hasSection() && !host.busy() && !host.marking()) {
      const chars = host.sectionLength();
      const { of } = host.pages()!.place();
      if (chars > 0 && of >= MEASURED_SCREENS) pageMeasure.keep(chars / of, of);
      return pageMeasure.kept()?.perScreen ?? null;
    }
    if (host.vertical()) return null;
    void pageMeasured.value;
    if (!mounted || !host.hasSection() || host.busy() || host.marking() || pageMeasure.settled()) return pageMeasure.kept()?.perScreen ?? null;
    measurePageLater();
    return pageMeasure.kept()?.perScreen ?? null;
  }

  function screensLeft(): number | null {
    const mounted = host.shown();
    if (host.pages() && mounted && host.hasSection() && !host.busy()) {
      const { at, of } = host.pages()!.place();
      return of - at;
    }
    // While the section is marked, its parts are not yet found and its later blocks may be held back.
    if (!mounted || !host.hasSection() || host.busy() || host.marking() || host.vertical()) return null;
    const { scroller, view } = mounted;
    const box = scroller.getBoundingClientRect();
    if (box.height <= 0) return null;
    // The chapter ends where the next part of the file starts, else where the section's text ends.
    const next = host.nextPartStart();
    // A whole section already measured: its screens as Contents counts them, less those above the screen's foot, so
    // that its first page says one page fewer than Contents, whatever the guessed heights below came to since (B2).
    const kept = next ? null : keptScreens(host.sectionIndex());
    if (kept !== null) return Math.max(0, kept - (scroller.scrollTop + box.height) / box.height);
    const end = next ? topOf(next) : view.content.getBoundingClientRect().bottom;
    return Math.max(0, (end - box.bottom + guessedGain(box.bottom, end)) / box.height);
  }

  function sectionScreens(index: number): number | null {
    if (index === host.sectionIndex()) measureSection();
    return keptScreens(index);
  }

  return { charsPerScreen, screensLeft, sectionScreens, measureSection, layoutNow };
}
