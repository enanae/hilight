/**
 * The rows around a chapter's text: Previous and Next above it, "Go on to …" below it, the chapter start's line
 * and the ends after each part (chapter-marks.ts). Shown when a section is shown, hidden while one loads.
 */
import { afterFrame, canWaitForFrames } from '../browser-turns';
import type { Book, TocItem } from '../types';
import { clearPartEnds as clearPartEndBoxes, goOnLabel, placePartEnds as placePartEndsIn, placeStartNote as placeStartNoteIn } from './chapter-marks';
import type { ChapterEnd, ChapterStart } from './reader';
import type { SectionSearch } from './section-search';
import { linePosition } from './axis';
import { appText, type SectionView } from './section-view';

/** The parts of the reading frame the rows live in, while a book's text is mounted. */
export interface RowFrame {
  host: HTMLElement;
  view: SectionView;
  start: HTMLElement;
  end: HTMLElement;
  startNext: HTMLElement;
  endOffer: ChapterEnd | null;
  startNote: ChapterStart | null;
}

export interface ChapterRows {
  /**
   * Show Previous / Next above the text when a section with words lies in their direction, and "Go on to …" below it
   * when one lies ahead (at the book's end the row goes: the end of the book is said in its place).
   */
  show(): Promise<void>;
  /**
   * Hide the three buttons. While a section loads their rows keep their room (a hidden button is only invisible, see
   * book-theme.css), so the text does not shift under a restored position when the buttons appear; with no book open
   * (`rows`) the rows go too.
   */
  hide(rows?: boolean): void;
}

interface Sources {
  frame: () => RowFrame | null;
  book: () => Book | null;
  sectionIndex: () => number;
  /** In vertical text and in right-to-left text the start row is at the right end and the end row at the left. */
  vertical: () => boolean;
  rtl: () => boolean;
  search: SectionSearch;
}

function tocSize(items: TocItem[]): number {
  return items.reduce((n, item) => n + 1 + tocSize(item.children), 0);
}

/**
 * What to call a spine section in the interface. A table of contents with fewer entries than a fifth of the sections
 * means the sections are not chapters (a scanned book with one section per printed page, for example).
 */
export function sectionNoun(book: Book | null): 'chapter' | 'section' {
  return book && tocSize(book.toc) < book.sectionCount / 5 ? 'section' : 'chapter';
}

/** The arrow of a row's button: the way it points and the end of the words it stands at. */
interface Arrow {
  points: 'left' | 'right';
  at: 'start' | 'end';
}

const SVG = 'http://www.w3.org/2000/svg';

/** Write a button's words, with the arrow drawn as the app's other arrows are (Icon.tsx, chevrons), not typed. */
function say(button: HTMLElement, words: string, arrow: Arrow | null): void {
  button.textContent = words;
  if (!arrow) {
    delete button.dataset.arrow;
    return;
  }
  button.dataset.arrow = arrow.points;
  const doc = button.ownerDocument;
  const svg = doc.createElementNS(SVG, 'svg');
  svg.setAttribute('class', 'hl-banner-arrow');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('aria-hidden', 'true');
  const path = doc.createElementNS(SVG, 'path');
  path.setAttribute('d', arrow.points === 'left' ? 'M14.5 6l-6 6 6 6' : 'M9.5 6l6 6-6 6');
  svg.append(path);
  if (arrow.at === 'start') button.prepend(svg);
  else button.append(svg);
}

export function createChapterRows({ frame, book, sectionIndex, vertical, rtl, search }: Sources): ChapterRows {
  /** The part-end boxes in the shown section's text. */
  let partEnds: HTMLElement[] = [];

  /** Take the part-end boxes out of the text (chapter-marks.ts). */
  function clearPartEnds(): void {
    clearPartEndBoxes(partEnds, frame()?.endOffer);
    partEnds = [];
  }

  function placeStartNote(mounted: RowFrame): void {
    const row = mounted.startNote?.row;
    if (row) placeStartNoteIn(mounted.view.content, row);
  }

  function placePartEnds(mounted: RowFrame, index: number): void {
    clearPartEnds();
    const offer = mounted.endOffer;
    const b = book();
    if (offer && b) partEnds = placePartEndsIn(mounted.view.content, offer, b, index, mounted.host.dataset.writing);
  }

  /** The section whose rows are up, in which frame and book: shown again (its words split anew), they stay up. */
  let up: { mounted: RowFrame; index: number; book: Book | null } | null = null;

  function hide(rows = false): void {
    const mounted = frame();
    up = null;
    if (!mounted) return;
    const { start, end, startNext } = mounted;
    for (const button of [start, end, startNext]) {
      button.hidden = true;
      button.removeAttribute('aria-busy');
      if (button.parentElement) button.parentElement.hidden = rows;
    }
    mounted.endOffer?.show(null);
    mounted.startNote?.show(null);
    clearPartEnds();
  }

  async function show(): Promise<void> {
    const mounted = frame();
    if (!mounted) return;
    const { start, end, startNext } = mounted;
    const index = sectionIndex();
    // The same section shown again (a word ignored splits its words anew, Ane 10 Dec): its chapter's end and buttons
    // stay as they are. Taken down and put up again, the end was gone for a frame and came back in steps, the page
    // ran short, and the word the panel had moved to near the end was left under the panel.
    const same = up !== null && up.mounted === mounted && up.index === index && up.book === book();
    if (!same) hide();
    up = { mounted, index, book: book() };
    // At once, unlike the buttons: it does not wait for the sections around, and the place is set after it.
    mounted.endOffer?.show(index);
    mounted.startNote?.show(index);
    placeStartNote(mounted);
    placePartEnds(mounted, index);
    const b = book();
    const noun = sectionNoun(b);
    const backward = vertical() || rtl();
    for (const row of [start.parentElement, end.parentElement]) row?.setAttribute('dir', rtl() ? 'rtl' : 'ltr');
    if (backward) {
      say(start, `Previous ${noun}`, { points: 'right', at: 'end' });
      say(startNext, `Next ${noun}`, { points: 'left', at: 'start' });
    } else {
      say(start, `Previous ${noun}`, { points: 'left', at: 'start' });
      say(startNext, `Next ${noun}`, { points: 'right', at: 'end' });
    }
    const onwards: Arrow | null = backward ? { points: 'left', at: 'end' } : null;
    if (!same) say(end, goOnLabel(b, null, noun), onwards);
    const [previous, next] = await Promise.all([search.withWords(index - 1, -1), search.withWords(index + 1, 1)]);
    if (frame()?.start !== start || book() !== b || sectionIndex() !== index) return;
    say(end, goOnLabel(b, next, noun), onwards);
    start.hidden = previous === null;
    end.hidden = startNext.hidden = next === null;
    if (start.parentElement) start.parentElement.hidden = previous === null && next === null;
    if (end.parentElement) end.parentElement.hidden = next === null;
  }

  return { show, hide };
}

/** Where a pressed row button was on screen: the button and its line along the scroll axis (see linePosition). */
export interface RowPress {
  keep: HTMLElement;
  line: number;
}

interface RowParts {
  vertical: () => boolean;
  onPrevious: (pressed: RowPress) => void;
  onNext: (pressed: RowPress) => void;
  onGoOn: (pressed: RowPress) => void;
  chapterEnd?: ((doc: Document) => ChapterEnd) | undefined;
  chapterStart?: ((doc: Document) => ChapterStart) | undefined;
}

/**
 * Put the rows around the view's text: Previous and Next above it, in a row; "Go on to …" alone below it, the
 * chapter's end above it. Returns the parts the frame keeps.
 */
export function buildChapterRows(host: HTMLElement, view: SectionView, { vertical, onPrevious, onNext, onGoOn, chapterEnd, chapterStart }: RowParts): Omit<RowFrame, 'host' | 'view'> {
  const doc = host.ownerDocument;

  /** onPress is given where the button was on screen when pressed (see the reader's keepOnScreen). */
  function banner(className: string, onPress: (pressed: RowPress) => void): HTMLElement {
    // The app's words, in its direction and language (appText); the row they sit in runs the way the book's pages go.
    const button = appText(doc.createElement('button'));
    button.type = 'button';
    button.classList.add('hl-banner', className);
    button.hidden = true;
    // Out of the Tab order: Shift+Tab from the text would jump to the chapter's end. Paging and the arrows reach the next chapter.
    button.tabIndex = -1;
    let starting = false;
    button.addEventListener('click', () => {
      if (starting) return;
      // Shown as pressed until the section it leads to is shown (ChapterRows.show hides it then).
      button.setAttribute('aria-busy', 'true');
      const pressed = { keep: button, line: linePosition(button.getBoundingClientRect(), vertical()).line };
      // The pressed look is drawn first: putting up a long chapter keeps the page busy, and nothing showed until it was up.
      const start = () => {
        starting = false;
        onPress(pressed);
      };
      starting = canWaitForFrames();
      if (starting) void afterFrame().then(start);
      else start();
    });
    return button;
  }

  function row(className: string, ...buttons: HTMLElement[]): HTMLElement {
    const div = doc.createElement('div');
    div.className = `hl-banner-row ${className}`;
    div.hidden = true;
    div.append(...buttons);
    return div;
  }

  const start = banner('hl-start-banner', onPrevious);
  const end = banner('hl-end-banner', onGoOn);
  const startNext = banner('hl-start-next', onNext);
  // The rows' places are kept (book-theme.css): the bottom one at the screen's bottom edge under a short section.
  host.dataset.chapterRows = '';
  view.content.before(row('hl-banner-row-start', start, startNext));
  const endRow = row('hl-banner-row-end', end);
  view.content.after(endRow);
  const endOffer = chapterEnd?.(doc) ?? null;
  if (endOffer) endRow.before(endOffer.row);
  const startNote = chapterStart?.(doc) ?? null;
  return { start, end, startNext, endOffer, startNote };
}
