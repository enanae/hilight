/**
 * Going from one section of the open book to another: loading it and showing it, Next and Previous, and reading the
 * next one ahead. What showing a section does to the page is reader.ts's render; what counts as the latest move is
 * open-section.ts's.
 */
import type { ReadonlySignal, Signal } from '@preact/signals-core';
import { whenIdle } from '../browser-turns';
import type { Book } from '../types';
import { turnChapter } from './chapter-turn';
import type { OpenSection } from './open-section';
import type { PagePlace } from './page-place';
import type { Arrival } from './place-host';
import type { SectionSearch } from './section-search';
import { sectionSize } from './section-size';
import type { ShownPart } from './shown-part';

/**
 * A section larger than this (about 3,000 words, in any script: see section-size.ts) is shown a frame after it is read,
 * laid out as it comes near the screen, and its words are marked in slices.
 */
const LONG_SECTION_SIZE = 20_000;

/** The number of the section to go to, or null for none; looked for in the book first when it is a promise. */
type Target = number | null | Promise<number | null>;

interface Page {
  open: OpenSection;
  book: ReadonlySignal<Book | null>;
  sectionIndex: Signal<number>;
  busy: Signal<boolean>;
  vertical: ReadonlySignal<boolean>;
  search: Pick<SectionSearch, 'withWords'>;
  part: Pick<ShownPart, 'words' | 'onScreen' | 'update'>;
  place: Pick<PagePlace, 'laidOut' | 'release' | 'scrollToStartOf' | 'holdPlace'>;
  /** Notes which section is asked for, until it is shown (on-screen.ts), and passes its number on. */
  goingTo(target: Target, arrival: Arrival): Target;
  drawFrame(): Promise<void>;
  /** Puts the open section on the page. */
  render(): void;
  whenMarked(): Promise<void>;
  updateProgress(): void;
}

export interface SectionMoves {
  /** Load and show a section; returns whether it was shown (false when stale or when there is no target). */
  show(target: Target, arrival: Arrival): Promise<boolean>;
  /**
   * The next (1) or previous (-1) section with words, at its start going forward and at its end
   * going back, unless the arrival says otherwise; a press while one is loading does nothing.
   */
  step(dir: 1 | -1, arrival?: Arrival): Promise<void>;
  /**
   * To the start of the next (1) or previous (-1) part of the section on screen, when the section holds several
   * chapters (a book whose contents point into one file at several places): "Next chapter" follows the contents,
   * not the book's files, which skipped ten stories of one book at once (bug check, 4 Dec). Returns whether it moved.
   */
  stepPart(dir: 1 | -1): boolean;
}

export function createSectionMoves({ open, book, sectionIndex, busy, vertical, search, part, place, goingTo, drawFrame, render, whenMarked, updateProgress }: Page): SectionMoves {
  /** The next / previous section press being loaded; a second press meanwhile does nothing. */
  let stepping: Promise<void> | null = null;

  async function show(target: Target, arrival: Arrival): Promise<boolean> {
    const b = book.value;
    if (!b) return false;
    open.jumped();
    const token = open.beginMove();
    const going = goingTo(target, arrival);
    busy.value = true;
    try {
      // The dimmed page and the pressed control are drawn before the work starts: a long section's
      // work fills the main thread, and nothing would show that the press was taken until it ends.
      // With no section on screen yet there is nothing to dim, and the app shows the opening itself.
      if (open.shown && place.laidOut()) await drawFrame();
      const index = await going;
      if (index === null || !open.isLatest(token)) return false;
      const section = await b.section(index);
      if (!open.isLatest(token)) return false;
      // Reading a long section and showing it are each a long piece of work: a frame between them.
      const long = sectionSize(section.html) > LONG_SECTION_SIZE;
      if (long && place.laidOut()) {
        await drawFrame();
        if (!open.isLatest(token)) return false;
      }
      const before = open.shown ? sectionIndex.value : null;
      open.show({ section, arrival, long });
      sectionIndex.value = index;
      render();
      if (before !== null && Math.abs(index - before) === 1 && open.screen && place.laidOut()) turnChapter(open.screen.view.content, open.screen.scroller, vertical.value);
      readAhead(b, index, token);
      return true;
    } finally {
      if (open.isLatest(token)) busy.value = false;
    }
  }

  /**
   * Read the next section once this one is marked and the browser is idle, so that Next shows it without reading it
   * first (a long one takes a phone a quarter of a second to read). The book keeps it (see epub.ts recentSections).
   */
  function readAhead(b: Book, index: number, token: number): void {
    if (index + 1 >= b.sectionCount || !place.laidOut()) return;
    void whenMarked()
      .then(() => whenIdle())
      .then(() => {
        if (open.isLatest(token) && book.value === b) void b.section(index + 1).catch(() => {});
      });
  }

  function stepPart(dir: 1 | -1): boolean {
    const { spans, parts } = part.words();
    if (!open.screen || busy.value || parts.length < 2) return false;
    const beside = parts[part.onScreen() + dir];
    if (!beside) return false;
    const target = beside.start ?? spans[beside.from];
    if (!target) return false;
    open.jumped();
    // The place held since the section opened is let go: paragraphs laid out late (content-visibility) would put it back.
    place.release();
    place.scrollToStartOf(target);
    place.holdPlace();
    updateProgress();
    part.update();
    return true;
  }

  function step(dir: 1 | -1, arrival: Arrival = dir === 1 ? 'top' : 'bottom'): Promise<void> {
    if (stepping) return stepping;
    const loading = show(search.withWords(sectionIndex.value + dir, dir), arrival).then(() => {});
    stepping = loading;
    const done = () => {
      if (stepping === loading) stepping = null;
    };
    loading.then(done, done);
    return loading;
  }

  return { show, step, stepPart };
}
