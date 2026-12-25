/**
 * The reader: shows the open book one spine section at a time in a host
 * element inside a scroll container, keeps the word colours in step with the
 * vocabulary, and turns gestures and commands into navigation and grades.
 */
import { keepScrollInRange } from './scroll-range';
import { rememberNounCapital, rememberShownForm } from '../vocab/shown-forms';
import { forms } from '../phrases/forms';
import { capitalisesNouns } from '../text/word-key';
import { opensSentence } from '../dictionary/casing';
import { textBefore } from '../dictionary/fetch-ahead-page';
import { batch, effect, signal, untracked, type ReadonlySignal, type Signal } from '@preact/signals-core';
import type { ChunkSource } from '../phrases/recognise';
import { DEFAULT_LEVELS, displayLevel, nextLevel, type LevelConfig } from '../levels/config';
import { KNOWN, type Book, type BookLocation, type Level, type Section, type WordLevel } from '../types';
import type { Vocabulary } from '../vocab/vocabulary';
import { forwardEdge, scrollAxis, smoothScroll } from './axis';
import { startVerticalPages, type VerticalPages } from './vertical-pages';
import { listenForPageGestures, type GestureScheme, type WordGestureHandlers } from './gestures';
import { isVocabularySpan, wordSpans } from './highlighter';
import { insideBox, isOnScreen } from './screen-words';
import { followWidth, watchScroller } from './scroller-watch';
import { buildChapterRows, createChapterRows, sectionNoun } from './chapter-rows';
import { markableUnasked, unaskedContextFor, wordsByLevel } from './unasked';
import { entriesIn, partEndAfter, sectionParts, type Part } from './parts';
import { createSectionWordIndex } from './section-word-index';
import { createSectionView, type SectionView } from './section-view';
import { afterFrame, whenIdle } from '../browser-turns';
import { frameYield, type SliceOptions } from './slices';
import { createLevelPainter, previewNextLevel } from './level-paint';
import { createTextLengths, textProgress, type TextLengthStore } from './text-lengths';
import { stepWhileMarking } from './marking-left';
import { wordOnAdjacentLine, type StopRule } from './word-stops';
import { createSectionSearch } from './section-search';
import { showsSpread, watchScreenShape } from './screen-shape';
import { sectionSize } from './section-size';
import { markPlace } from './place-mark';
import { isRightToLeft } from '../text/script';
import { notePageTurn } from './page-turns';
import { shownLanguageTag } from '../text/chinese-script';
import { createWordTally } from './word-tally';
import { createSectionMarking } from './section-marking';
import { createPagePlace, type Arrival } from './page-place';
import { createSectionScreens } from './section-screens';
import { createLongLayout, laysOutLate, PUT_BACK_CHARS } from './long-layout';
import { createLeadRow } from './lead-row';
import { turnChapter } from './chapter-turn';

export interface ReaderElements {
  scroller: HTMLElement;
  host: HTMLElement;
}

export interface ReaderOptions {
  /** The saved levels: read per word, set by a tap or a key, and heard when they change; loaded before words are counted. */
  vocabulary: Pick<Vocabulary, 'level' | 'levelWord' | 'set' | 'subscribe'> & Partial<Pick<Vocabulary, 'load'>>;
  /**
   * Whether a printed word is an ordinary word of the language (see unasked.ts): a word printed with a capital
   * everywhere that is not one looks like a name, which the app never marks on its own. Every word when absent.
   */
  ordinaryWord?(language: string, printed: string): boolean;
  /** Called when the reader asks for a word's definition (long press, right-click). */
  onDefine(span: HTMLElement, byRightClick?: boolean): void;
  /** A drag across words, Shift+click, and a drag the browser took over (see WordGestureHandlers). */
  onSelect?: WordGestureHandlers['onSelect'];
  onSelectCancel?: WordGestureHandlers['onSelectCancel'];
  onExtend?: WordGestureHandlers['onExtend'];
  /** A finger tap just beside a word (see WordGestureHandlers): returns whether it was taken. */
  onTapNear?: WordGestureHandlers['onTapNear'];
  /**
   * Whether a book that asks for vertical text is shown that way (story V4: the reader's choice for that book, else
   * yes). Read in an effect, so the signals it reads are followed; the reader follows it (see setVerticalText).
   */
  verticalFor?: (book: Book) => boolean;
  /**
   * The signals the reader keeps the book shown, its vertical text and its right-to-left text in, when given (state.ts
   * holds them, so that the start page, the frame and the tips can read them before the reader's code has arrived);
   * else its own.
   */
  shownIn?: { book: Signal<Book | null>; vertical: Signal<boolean>; rtl?: Signal<boolean> };
  /** A tap on a word, before the reader changes its level: returns true when it took the tap (the word-by-word mode moves there). */
  onTapWord?(span: HTMLElement, finger: boolean): boolean;
  /** The ring of levels (see WordGestureHandlers): offered only for a word with a level (not a name or a grammar word). */
  onRingStart?: WordGestureHandlers['onRingStart'];
  onRingMove?: WordGestureHandlers['onRingMove'];
  onRingEnd?: WordGestureHandlers['onRingEnd'];
  /** The reader's choice of gestures for a finger (see gestures.ts); today's when absent. */
  gestureScheme?(): GestureScheme;
  /**
   * How far, in px, something lying over the page covers the scroller's far end now (a tip or a toast above the
   * footline): a page turn goes that much less, so the lines it covered come first on the next page (story RT10).
   */
  coveredAtEnd?(scroller: HTMLElement): number;
  /** The word in focus (the word-by-word mode's), brought back into view when vertical text reflows. */
  inFocus?(): HTMLElement | null;
  /** Keeps the measured text lengths of a book between visits, so that its percentage is there at once. */
  textLengths?: TextLengthStore;
  /** The reader's levels, in order: a tap moves a word to the next, and the counts follow them. The default's when absent. */
  levels?: ReadonlySignal<LevelConfig>;
  /** The level a tap moves a word on to; the next in the order of `levels` when absent. */
  nextLevel?: (level: number) => Level;
  /** Whether a mouse click on a word moves it on a level now: the word under the pointer then wears that level faintly. */
  clickMovesOn?: () => boolean;
  /** How long work done in slices (marking words, repainting levels) runs between yields; the browser's defaults when absent (tests pass their own). */
  slices?: Pick<SliceOptions, 'budgetMs' | 'yieldTo' | 'now'>;
  /** Resolves once the browser has drawn the frame that shows a navigation has started (afterFrame when absent). */
  frame?: () => Promise<void>;
  /** The saved phrases, drawn as chunks where they occur (src/phrases/chunks.ts); none when absent. */
  chunks?: ChunkSource;
  /**
   * What is shown at the end of a chapter, above "Go on to …" (its title, mark
   * the rest, the warm-up for the next chapter, or the end of the book:
   * src/app/chapter-end.tsx): made once with its row, then told the section
   * shown (null while one loads or none is shown).
   */
  chapterEnd?(doc: Document): ChapterEnd;
  /**
   * What is shown at a chapter's start, above its text (a line saying what HiLight guessed about the book, story MA5):
   * made once with its row, then told the section shown (null while one loads or none is shown).
   */
  chapterStart?(doc: Document): ChapterStart;
  /**
   * Changes whenever a setting changes how the text is laid out (text size,
   * line spacing, justification, the page's width). The first word on screen
   * is kept where it is while the text is laid out again.
   */
  layout?: ReadonlySignal<unknown>;
}

/** What the reader shows at a chapter's end besides its own buttons (see ReaderOptions.chapterEnd). */
export interface ChapterEnd {
  readonly row: HTMLElement;
  show(sectionIndex: number | null): void;
  /**
   * The end of one part of a section that holds several (tales in one file), drawn into `box`, which sits in the text
   * before the next part; null takes it away.
   */
  part?(box: HTMLElement, at: { sectionIndex: number; part: number; label: string | null } | null): void;
}

/** What the reader shows at a chapter's start, above its text (see ReaderOptions.chapterStart). */
export interface ChapterStart {
  readonly row: HTMLElement;
  show(sectionIndex: number | null): void;
}

/**
 * Where the reader is in a book: the section, how far it is scrolled (0..1),
 * and, when known, the first word on screen as the number of characters of
 * the section's text before it (see text-place.ts). The word is what a
 * place is restored by; the fraction is the fallback.
 */
export interface ReadingPlace {
  sectionIndex: number;
  scrollFraction: number;
  textOffset?: number;
  /**
   * How far the first word's line sat from the top of the page, in lines (a share of its line height; negative when
   * it was partly above). Restored with the word, so the page opens exactly as it was left, not with that line snapped
   * to the top (six-week plan C2: a reopened tablet moved the place by 0.9 of a line).
   */
  lineShift?: number;
}

/** The first word on screen within the shown section: its text offset, and its line's distance from the top in lines. */
export interface PlaceOnScreen {
  textOffset: number;
  lineShift: number;
}

/**
 * The text a place restored by its fraction holds: its word's, or the section's first character for a place kept at the
 * section's start (fraction 0, no word). Without it, a short section not yet drawn to its end is at its start and its
 * end at once, and was held at the end: the starter book reloaded at the end of its first story, the chapter's end card
 * on screen (Must 4.3, 15 Dec).
 */

function heldText(arrival: Arrival): number | undefined {
  if (typeof arrival !== 'object' || !('fraction' in arrival)) return undefined;
  return arrival.textOffset ?? (arrival.fraction === 0 ? 0 : undefined);
}

/** The place of the first word on screen, given its text offset (none at a section's start or end) and its line's shift. */
function placeOf(textOffset: number | undefined, lineShift: () => number | undefined): PlaceOnScreen | null {
  return textOffset === undefined ? null : { textOffset, lineShift: lineShift() ?? 0 };
}

/**
 * The part of the shown section's text on screen, as shares of its characters (0..1): from the first word on screen
 * to the end of the last one, 0 and 1 when the section's start or end is on screen. With where each of its parts
 * (chapters that share the file) starts, by its contents entry's fragment (null for the section's top).
 */
export interface ScreenSpan {
  sectionIndex: number;
  from: number;
  to: number;
  parts: { fragment: string | null; from: number }[];
}

/** Different words by the level they are shown as (see displayLevel): every configured level's id, 0 when it has none. */
export type WordCounts = Readonly<Partial<Record<Level, number>>>;

export interface Reader {
  readonly book: ReadonlySignal<Book | null>;
  readonly sectionIndex: ReadonlySignal<number>;
  /** A section is being loaded; the section on screen is the one before it. */
  readonly busy: ReadonlySignal<boolean>;
  /**
   * The shown section's words are still being marked, a slice at a time:
   * those on screen first, the rest after. The counts, the parts and the
   * part label are set when it ends; until then they are those of no words.
   */
  readonly marking: ReadonlySignal<boolean>;
  /**
   * Counts up each time the shown section's pages change with no scroll: a long section's far paragraphs all laid out
   * (late-layout.ts; pages counted before then were partly guessed from characters), or a book's title page taken away
   * (walk of 21 Dec 2026: the bottom bar kept "2 pages left" from under the title page while Contents said 1). A count
   * shown then (the bottom bar's pages left) is worked out again.
   */
  readonly pagesChanged: ReadonlySignal<number>;
  /** How much of the shown section's text is marked, 0..1, while marking. */
  readonly markProgress: ReadonlySignal<number>;
  /** Different words in the part of the shown section on screen (see partLabel), by the level they are shown as, each counted once; names and grammar words are not counted. */
  readonly counts: ReadonlySignal<WordCounts>;
  /**
   * The label of the contents entry for the chapter on screen, or null when
   * no entry points into the shown section. When a section holds several
   * chapters (two or more contents entries point into it), it is divided at
   * their elements into parts, and the part on screen is the one that holds
   * the first word on screen; "Mark known", the word-by-word mode and the counts work on that part.
   */
  readonly partLabel: ReadonlySignal<string | null>;
  /**
   * Where a section holds several chapters: the fragment of the contents entry of the part on screen (null for the
   * section's top), so that Contents can tell which of its entries the reader is in. Undefined otherwise.
   */
  readonly partFragment: ReadonlySignal<string | null | undefined>;
  /**
   * How far through the book the reader is, 0..1: the share of the book's
   * text before the place on screen (see text-lengths.ts). Null while the
   * sections are being measured, after a book is opened for the first time.
   * A book with no text at all counts sections instead.
   */
  readonly progress: ReadonlySignal<number | null>;
  /** How much text each section of the open book holds (see text-lengths.ts); null until measured. */
  readonly sectionLengths: ReadonlySignal<readonly number[] | null>;
  /** The shown section runs right to left (the computed direction of its content's first element). */
  readonly rtl: ReadonlySignal<boolean>;
  /** The book is shown top to bottom, lines running right to left, and the page scrolls to the left. */
  readonly vertical: ReadonlySignal<boolean>;
  /**
   * Counts the moves that are not reading on (story RK1): opening a book, Contents, a link in the book, Previous or
   * Next chapter above the text, going back to a place, showing a word from the vocabulary. Scrolling, paging and
   * "Go on to" under the text are reading on and leave it alone.
   */
  readonly jumps: ReadonlySignal<number>;

  /** Attach to the page; call once the elements exist. Returns a detach function. */
  mount(elements: ReaderElements): () => void;
  open(book: Book, language: string, at?: ReadingPlace): Promise<void>;
  /** Close the book (book.close()). */
  close(): void;
  /** Re-highlight the shown section in another language. */
  /**
   * Split the shown section's words again for this language. `texts`: only these printed texts are split differently
   * (the reader's corrections), so only the blocks that hold them are split again, at once.
   */
  setLanguage(language: string, texts?: readonly string[]): void;
  /** The reader's setting: show books that ask for vertical text that way. Keeps the reading position. */
  setVerticalText(on: boolean): void;
  goTo(location: BookLocation): Promise<void>;
  /** Go back to a place kept with position(): its section, scrolled to the same spot (Contents' "Back to my place"). */
  returnTo(place: ReadingPlace): Promise<void>;
  /**
   * Show one word of the book: its section, scrolled so that the word is in
   * the middle of the screen and marked until the next press on the page (book-words.css,
   * .hl-found). `nth`: which of the section's words with that key, counted
   * from 0 (vocab/occurrences.ts); the first when the section has fewer.
   */
  revealWord(at: { sectionIndex: number; word: string; nth: number }): Promise<void>;
  nextSection(): Promise<void>;
  previousSection(): Promise<void>;
  /** Scroll one screen (with 40 px overlap), or move to the next / previous section at the end. */
  pageForward(): Promise<void>;
  pageBack(): Promise<void>;
  /** Where the reader is, for saving. */
  position(): ReadingPlace;
  /** How far through the shown section the place is (0..1), by its text rather than the scroll (see textFraction). */
  placeInSection(): number;
  /**
   * The shown section's text on screen (see ScreenSpan), or null while a section loads, nothing is laid out, or no word
   * is seen under a book's title page (walk of 21 Dec 2026: the first chapter was ticked read on the title page).
   */
  screenSpan(): ScreenSpan | null;
  /**
   * How many screens of the chapter on screen are still below the screen, at the reader's own text size: 0 when the
   * chapter's last line is on screen. Null while nothing is shown, or in vertical text.
   */
  screensLeft(): number | null;
  /**
   * Characters of text on one screen at the reader's own text size, measured on the shown section once it is marked
   * (the last measure while a section loads, or when the shown one is under two screens). Null until measured, or
   * in vertical text.
   */
  charsPerScreen(): number | null;
  /**
   * How many screens a section fills at the reader's own text size, once it has been shown at this size and screen
   * (its paragraphs not drawn yet counted by their characters); null for one not shown, or in vertical text that
   * scrolls. Contents counts the pages of a chapter shown by it, so they agree with the bottom bar.
   */
  sectionScreens(index: number): number | null;
  /**
   * Set every unknown word (level 0) of the part on screen to known; words at the reader's own levels and names stay.
   * Waits for the marking to end, and reads the words a slice at a time. Returns the previous levels (for undo) and
   * how many words at the reader's levels were left alone; nothing when another section was shown meanwhile.
   * With atEnd, the section's last part (the one its end follows) wherever the page is; with a number, that part.
   */
  /**
   * `count`: the different words it marked, as countSectionUnknown counted them; `previous` may hold more rows (a
   * word's other forms that changed with it).
   */
  markSectionKnown(atEnd?: boolean | number): Promise<{ previous: WordLevel[]; kept: number; count: number }>;
  /**
   * How many different words markSectionKnown would change now; 0 when another section was shown meanwhile.
   * With atEnd, in the section's last part (the one its end follows) wherever the page is.
   */
  countSectionUnknown(atEnd?: boolean | number): Promise<number>;
  /** The words, as written on the page's spans, that markSectionKnown would change now (SF5: Sort them first). */
  unknownWordsIn(atEnd?: boolean | number): Promise<Set<string>>;
  /** The different words of the shown section marked so far, as their spans name them. */
  sectionWords(): string[];
  /** Resolves when the shown section's words are all marked and painted (at once when they are). */
  whenMarked(): Promise<void>;
  /** Whether the app may give this word a level on its own (Mark the rest, read past): see unasked.ts. */
  mayMarkUnasked(span: HTMLElement): boolean;
  /**
   * A box above the first paragraph on screen, in the book's text but not of it (partEndBox): `draw` fills it, and is
   * called with null when it goes. The page is moved so that the box is at the top, the paragraph under it (SF4).
   * Returns what takes it away; it goes too when another section is shown. Null when no words are on screen.
   */
  showLead(draw: (box: HTMLElement | null) => void): (() => void) | null;
  /** Move a word span's level on to the next in the configured order: unknown, the reader's levels, known, unknown. */
  cycle(span: HTMLElement): Promise<void>;
  /** The first word on screen, or null when no section is shown (Settings' book card starts its text there). */
  firstWordOnScreen(): HTMLElement | null;
  /**
   * Keep the place through a reflow about to happen (the page rewrapped narrower or wider): `at`, a place taken
   * earlier with placeOnScreen, else the first word on screen where it is.
   */
  holdPlace(at?: PlaceOnScreen): void;
  /** Keep a word on screen where it is through a reflow about to happen: the word the reader just pressed. */
  holdWord(word: HTMLElement): void;
  /** The first word on screen, by its text and how far it sits from the top in lines; null at a section's start or end. */
  placeOnScreen(): PlaceOnScreen | null;
  /**
   * Every word span on screen, in reading order, with its place among the shown section's words; none while the page
   * is not laid out (the reading record notes the words passed, story SP1).
   */
  wordsOnScreen(): { span: HTMLElement; at: number }[];
  /**
   * The marked word spans from `from` on, in reading order, at most `count`. Unlike wordBeside it does not finish
   * the marking first: in a long chapter still being marked, the words after the screen may not be there yet.
   */
  markedWordsFrom(from: HTMLElement, count: number): HTMLElement[];
  /** Set a word span's level, as a tap does (the definition popup's status control). */
  setLevel(span: HTMLElement, level: Level): Promise<void>;
  /**
   * Where the word-by-word mode starts: the word last tapped or last open in the panel (stepsStartAt), if it is still on
   * screen, or the next one after it on screen that the mode stops at; else the first word on screen it stops at (see
   * stopsAt, by the rule: the words not known unless it says otherwise), else the next one after the
   * screen. Null when the section has none from there on.
   */
  firstStop(rule?: StopRule): { span: HTMLElement; onScreen: boolean } | null;
  /** The word panel was closed on this word: the word-by-word mode starts there again, while the word is on screen. */
  stepsStartAt(span: HTMLElement): void;
  /**
   * The buttons under the shown chapter's text, in the order they show: the chapter's or the book's end
   * (ReaderOptions.chapterEnd) and "Go on to …"; with `onScreen`, only those on screen. They stay out of the browser's
   * Tab order (Shift+Tab from the text would jump there); the shortcuts take Tab to them (shortcuts.ts).
   */
  endControls(onScreen?: boolean): HTMLElement[];
  /**
   * The buttons of what showLead drew before the first paragraph (a book's title page, with Start reading); with
   * `onScreen`, only those on screen. The shortcuts take Tab to them before the words (shortcuts.ts).
   */
  leadControls(onScreen?: boolean): HTMLElement[];
  /**
   * The word after (dir 1) or before (dir -1) `from` that the word-by-word mode
   * stops at, in the part (chapter) that holds `from`, and whether it is on screen.
   * Null at the part's end, or when `from` is not a word of the shown section.
   */
  wordBeside(from: HTMLElement, dir: 1 | -1, rule?: StopRule): { span: HTMLElement; onScreen: boolean } | null;
  /**
   * The same on the next (dir 1) or previous (dir -1) line, nearest along the line to `column` (else to `from`); in
   * vertical text a line is a column.
   */
  wordOnLine(from: HTMLElement, dir: 1 | -1, rule?: StopRule, column?: HTMLElement): { span: HTMLElement; onScreen: boolean } | null;
  /**
   * Past the end (dir 1) or start (dir -1) of the part that holds `from`: the
   * first (last) word to stop at in the next (previous) part of the section
   * with one, else in the neighbouring section, which is shown. Returns that
   * word and the label of its part, or null when there is none.
   */
  crossFrom(from: HTMLElement, dir: 1 | -1, rule?: StopRule): Promise<{ span: HTMLElement; label: string | null } | null>;
  /**
   * Scroll on towards the end that follows `from`'s part (the chapter's end, or a tale's end in a file of several), as
   * far as brings that end's top to the top of the screen, but never so far that `from` leaves the screen's top: text
   * still to read after `from` stays in view.
   */
  scrollToEndAfter(from: HTMLElement): void;
  /** Mark every word of the shown section now, in one piece (a caller that needs every span). */
  finishMarking(): void;
}


const SCREEN_OVERLAP_PX = 40;
/** Scroll positions this close to an end count as at the end. */
const END_SLACK_PX = 5;
/**
 * Marks a word revealed from a word's page (revealWord, book-words.css) until the reader's next step in the book: a
 * press on the page, or another word revealed. A mark that faded on a timer was gone before readers found it (R21,
 * graham-8), and a message lasts until the next step (style guide 2.7).
 */
const FOUND_CLASS = 'hl-found';
/** The room, in px, kept between the screen's top and a word scrolled up towards the end after it (scrollToEndAfter). */
const ROOM_ABOVE_WORD = 48;

/**
 * A section larger than this (about 3,000 words, in any script: see section-size.ts) is shown a frame after it is read,
 * laid out as it comes near the screen, and its words are marked in slices.
 */
const LONG_SECTION_SIZE = 20_000;
/** Characters of text a long section opened at its top shows before the rest is laid out: the screen and the next, at small text on a computer. */
const FIRST_SHOWN_CHARS = 10_000;

/** Every configured level at 0. */
function noCounts(levels: LevelConfig): WordCounts {
  return Object.fromEntries(levels.map((level) => [level.id, 0]));
}

/**
 * Runs the text right to left when the book's language is written so. Many Arabic books set no direction of their
 * own (the browser would then lay them out left to right); a section's own dir="ltr" or dir="rtl" still wins.
 */
function setDefaultDirection(content: HTMLElement, language: string): void {
  if (isRightToLeft(language)) content.dir = 'rtl';
  else content.removeAttribute('dir');
}

export { sectionNoun };

/** The buttons that can be pressed now: shown and not greyed out; with `onScreen`, only those in the scroller's view. */
function pressable(buttons: HTMLElement[], scroller: HTMLElement, onScreen: boolean): HTMLElement[] {
  return buttons.filter((button) => !(button as HTMLButtonElement).disabled && button.getClientRects().length > 0 && (!onScreen || isOnScreen(scroller, button)));
}

export function createReader({ vocabulary, onDefine, onSelect, onSelectCancel, onExtend, onTapNear, verticalFor, shownIn, onTapWord, onRingStart, onRingMove, onRingEnd, gestureScheme, coveredAtEnd, inFocus, textLengths, levels: levelSetting, nextLevel: nextLevelOption, clickMovesOn, slices, frame: drawFrame = afterFrame, chunks, layout, chapterEnd, chapterStart, ordinaryWord = () => true }: ReaderOptions): Reader {
  const levels = () => levelSetting?.value ?? DEFAULT_LEVELS;
  const book = shownIn?.book ?? signal<Book | null>(null);
  const sectionIndex = signal(0);
  const busy = signal(false);
  const marking = signal(false);
  const pagesChanged = signal(0);
  const markProgress = signal(1);
  const counts = signal<WordCounts>(noCounts(levels()));
  const partLabel = signal<string | null>(null);
  const partFragment = signal<string | null | undefined>(undefined);
  const progress = signal<number | null>(null);
  const rtl = shownIn?.rtl ?? signal(false);
  const vertical = shownIn?.vertical ?? signal(false);
  /** Whole pages of vertical text on a phone (story VR7), while shown. */
  let pages: VerticalPages | null = null;
  const jumps = signal(0);
  /** Set while the reader reads on into the next section (paging past the end, "Go on to"), which is not a jump. */
  let readingOn = false;
  /** A move that is not reading on (see Reader.jumps). */
  const jumped = () => {
    if (!readingOn) jumps.value++;
  };
  /** Moves into the next section by reading on. */
  const readOn = <T,>(move: () => T): T => {
    readingOn = true;
    try {
      return move();
    } finally {
      readingOn = false;
    }
  };

  let language = '';
  /** The reader's setting; the book decides whether it applies. */
  let verticalText = false;
  let shown: { section: Section; arrival: Arrival; long: boolean } | null = null;
  let mounted: {
    scroller: HTMLElement;
    host: HTMLElement;
    view: SectionView;
    start: HTMLElement;
    end: HTMLElement;
    startNext: HTMLElement;
    endOffer: ChapterEnd | null;
    startNote: ChapterStart | null;
  } | null = null;
  /** Bumped by every navigation, so a section that finishes loading late is dropped. */
  let navigation = 0;
  /** Finds the chapters to go to: those with words or pictures, those with a word to stop at. */
  const search = createSectionSearch(() => book.value, () => language, vocabulary);
  /** Previous, Next and Go on around the text, the chapter start's line and the part ends. */
  const chapterRows = createChapterRows({ frame: () => mounted, book: () => book.value, sectionIndex: () => sectionIndex.value, vertical: () => vertical.value, rtl: () => rtl.value, search });
  /** Characters of text per section of the open book, once measured, and their measuring (text-lengths.ts). */
  const sectionLengths = signal<readonly number[] | null>(null);
  const lengths = createTextLengths(textLengths, (measured, found) => {
    if (book.value !== measured) return false;
    sectionLengths.value = found;
    updateProgress();
    return true;
  });
  /** The word last tapped, or last open in the word panel (stepsStartAt): where the word-by-word mode starts. */
  let lastUsed: HTMLElement | null = null;
  /** The shown section's word spans in document order, and its parts as ranges of them; rebuilt with the spans. */
  let words: { spans: HTMLElement[]; parts: Part[] } = { spans: [], parts: [] };
  /** The part on screen. */
  let partIndex = 0;
  /** Where the reader is on the page, and keeping it there (page-place.ts). */
  const place = createPagePlace({
    shown: () => mounted,
    arrival: () => shown?.arrival ?? null,
    vertical: () => vertical.value,
    busy: () => busy.value,
    markedSpans: () => words.spans,
    shownSpans: () => shownSpans(),
    offsetOf: (word) => offsetOf(word),
    farText: () => long.farText(),
  });
  const { holdPlace, holdFirstWord, scrollTo, scrollToStartOf, keptBelowTheTop, onScreen, firstVisibleWord, firstWordShift, atSectionEnd, atSectionStart, firstWordOffset, scrollFraction, layOutBefore, layOutPassed, laidOut } = place;
  /** The box above the first paragraph on screen (lead-row.ts). */
  const lead = createLeadRow({
    shown: () => mounted,
    firstVisibleWord: () => firstVisibleWord(),
    vertical: () => vertical.value,
    release: () => place.release(),
    scrollToStartOf: (element) => scrollToStartOf(element),
    holdPlace: () => holdPlace(),
    changed: () => void pagesChanged.value++,
  });
  /** How a long section comes into the layout (long-layout.ts). */
  const long = createLongLayout({
    shown: () => mounted,
    navigation: () => navigation,
    vertical: () => vertical.value,
    frame: () => drawFrame(),
    layOutPassed: () => layOutPassed(),
    allLaidOut: () => void pagesChanged.value++,
    broughtBack: (all) => {
      pages?.textMoved();
      if (!all) return;
      pages?.settled();
      pagesChanged.value++;
    },
  });
  /** How much of the book fits on a screen at the reader's layout (section-screens.ts). */
  const screens = createSectionScreens({
    book: () => book.value,
    sectionIndex: () => sectionIndex.value,
    shown: () => mounted,
    hasSection: () => shown !== null,
    busy: () => busy.value,
    marking: () => marking.value,
    vertical: () => vertical.value,
    pages: () => pages,
    sectionLength: () => sectionLengths.value?.[sectionIndex.value] ?? 0,
    markedTotal: () => markedOffsets()?.total ?? 0,
    nextPartStart: () => words.parts[partOnScreen() + 1]?.start ?? null,
  });
  /** Wraps the shown section's words in spans and draws its saved phrases (section-marking.ts). */
  const marker = createSectionMarking({
    shown: () => mounted,
    language: () => language,
    vocabulary,
    ...(chunks && { chunks }),
    vertical: () => vertical.value,
    laidOut,
    long: () => shown?.long ?? false,
    entries: () => (book.value ? entriesIn(book.value.toc, sectionIndex.value) : []),
    firstVisibleWord: () => firstVisibleWord(),
    ...(slices && { slices }),
    puttingBack: () => long.puttingBack(),
    started: (fraction, parts) =>
      batch(() => {
        marking.value = true;
        markProgress.value = fraction;
        counts.value = noCounts(untracked(levels));
        partLabel.value = parts.length === 1 ? (parts[0]?.label ?? null) : null;
        partFragment.value = undefined;
      }),
    progressed: (fraction) => (markProgress.value = fraction),
    marked,
  });
  /** The counts of the part shown, kept to count again only what a mark changed. */
  const tally = createWordTally();
  const { shownSpans, markedOffsets, offsetOf, partSpans, partOf, stopFrom, partAround, stopAround, stopBeside, stopFromWord } = createSectionWordIndex({
    content: () => mounted?.view.content ?? null,
    words: () => words,
    marking: () => marker.job() !== null,
  });
  /** Paints the levels of changed words on their spans, then counts (level-paint.ts). */
  const painter = createLevelPainter({ spansOf: () => marker.spansByWord(), levelOf: (word) => vocabulary.level(language, word), painted: countChanged, firstOnScreen: () => firstVisibleWord(words.spans), slices });
  /** The next / previous section press being loaded; a second press meanwhile does nothing. */
  let stepping: Promise<void> | null = null;


  /** Load and show a section; returns whether it was shown (false when stale or when there is no target). */
  async function show(target: number | null | Promise<number | null>, arrival: Arrival): Promise<boolean> {
    const b = book.value;
    if (!b) return false;
    jumped();
    const token = ++navigation;
    busy.value = true;
    try {
      // The dimmed page and the pressed control are drawn before the work starts: a long section's
      // work fills the main thread, and nothing would show that the press was taken until it ends.
      // With no section on screen yet there is nothing to dim, and the app shows the opening itself.
      if (shown && laidOut()) await drawFrame();
      const index = await target;
      if (index === null || token !== navigation) return false;
      const section = await b.section(index);
      if (token !== navigation) return false;
      // Reading a long section and showing it are each a long piece of work: a frame between them.
      const long = sectionSize(section.html) > LONG_SECTION_SIZE;
      if (long && laidOut()) {
        await drawFrame();
        if (token !== navigation) return false;
      }
      const before = shown ? sectionIndex.value : null;
      shown = { section, arrival, long };
      sectionIndex.value = index;
      render();
      if (before !== null && Math.abs(index - before) === 1) if (mounted && laidOut()) turnChapter(mounted.view.content, mounted.scroller, vertical.value);
      readAhead(b, index, token);
      return true;
    } finally {
      if (token === navigation) busy.value = false;
    }
  }

  /**
   * Read the next section once this one is marked and the browser is idle, so that Next shows it without reading it
   * first (a long one takes a phone a quarter of a second to read). The book keeps it (see epub.ts recentSections).
   */
  function readAhead(b: Book, index: number, token: number): void {
    if (index + 1 >= b.sectionCount || !laidOut()) return;
    void whenMarked()
      .then(() => whenIdle())
      .then(() => {
        if (token === navigation && book.value === b) void b.section(index + 1).catch(() => {});
      });
  }

  /** Lay the host out top to bottom when the setting is on and the open book asks for it; the scroller then scrolls sideways. */
  function applyLayout(): void {
    vertical.value = verticalText && book.value?.vertical === true;
    if (!mounted) return;
    const { scroller, host } = mounted;
    // writing-mode on the scroller makes it scroll sideways from the right edge; the host and the shadow root inherit it.
    scroller.style.writingMode = vertical.value ? 'vertical-rl' : '';
    // The scroller's margins in vertical text are in reader-area.css (.epub-scroller[data-writing]): 32 px from the screen's
    // edges on a phone, a block of columns in the middle of the window on a computer (story V5).
    for (const element of [scroller, host]) {
      if (vertical.value) element.dataset.writing = 'vertical-rl';
      else delete element.dataset.writing;
    }
    applyPages();
  }

  /** Vertical text turns whole pages (story VR7): one on a phone, two side by side wider (VR11). */
  function applyPages(): void {
    // Pages are measured from the laid-out text: none while the page is hidden (or in jsdom); the next section's
    // layout starts them.
    if (!mounted || !vertical.value || !laidOut()) {
      pages?.stop();
      pages = null;
      return;
    }
    pages ??= startVerticalPages(mounted.scroller, {
      root: () => mounted?.host.shadowRoot ?? null,
      ...(inFocus && { inFocus }),
      words: () => words.spans,
      firstWord: () => firstVisibleWord(words.spans),
      onPage: () => updateProgress(),
      // Wider than a phone, two pages side by side (story VR11).
      spread: showsSpread,
    });
  }

  const axis = () => scrollAxis(vertical.value);

  /**
   * Show the section: its text first, unmarked (a word's mark takes no room, so marking moves
   * nothing), at its place; then its words are marked (see markWords).
   */
  function render(): void {
    stopMarking();
    if (mounted && shown) {
      const { view } = mounted;
      // Read before anything below changes the page: read after the language or the long-section mark changed, it made
      // the browser work out the styles and layout of the whole section still shown (2 s at 4x slower going on from a
      // Chinese chapter of 80,000 characters, 23 Dec 2026).
      const onScreen = laidOut();
      applyLayout();
      // The book's language, so that a screen reader picks its voice and the browser its fonts and hyphenation. Set
      // before the section goes in: set after, it made the browser work out the long section's styles a second time.
      // A Traditional Chinese book is tagged zh-Hant, so that it is drawn in the Traditional face (chinese-script.ts).
      view.content.lang = shownLanguageTag(language, shown.section.html);
      setDefaultDirection(view.content, language);
      long.stop();
      if (shown.long && laysOutLate()) view.content.dataset.hlLong = '';
      else delete view.content.dataset.hlLong;
      // A long section opened at its top shows its first screens first; elsewhere its place needs the whole layout.
      const holds = shown.arrival === 'top' && shown.long && onScreen;
      view.show(shown.section, holds ? FIRST_SHOWN_CHARS : undefined);
      // Set before the marking starts, which counts the words once every block is back (see markWords).
      long.shown(holds);
      // A section marked at once is marked before its place is set: words wrapped after it would make the
      // browser's scroll anchoring move the page, and show its scrollbar, which then takes taps at the edge.
      const atOnce = marker.marksAtOnce();
      if (atOnce) marker.markWords();
      const first = view.content.firstElementChild;
      rtl.value = first !== null && getComputedStyle(first).direction === 'rtl';
      // Before the position is set: the rows take their room at once (see hideBanners), so the text does not shift afterwards.
      void showBanners();
      place.release();
      scrollTo(shown.arrival);
      if (!atOnce) marker.markWords();
      // Once the words on screen are marked (a long section marks them first), the first of them is kept in place.
      const arrival = shown.arrival;
      if (arrival === 'bottom' || (typeof arrival === 'object' && 'fraction' in arrival) || keptBelowTheTop(arrival)) {
        holdPlace(heldText(arrival), typeof arrival === 'object' && 'fraction' in arrival ? arrival.lineShift : 0, arrival === 'bottom');
      }
      // The new section's pages, from where it was opened.
      pages?.measure();
    }
    updateProgress();
  }


  /** The text is about to change size: its first word on screen is kept there, with only the text around it changed at once. */
  function holdPlaceForSize(): void {
    const partly = long.leaveOutForSize();
    holdFirstWord(partly && vertical.value);
    if (partly) pages?.hold();
  }

  /** What markableUnasked needs to know about the shown section. */
  const unaskedContext = () => unaskedContextFor(language, ordinaryWord, marker.spansByWord());

  /**
   * The different words of the part on screen still at unknown, and those at the reader's own levels,
   * once the marking has ended; read a slice at a time. Null when another section was shown meanwhile.
   */
  async function partWordsByLevel(atEnd: boolean | number = false): Promise<{ unknown: Set<string>; kept: Set<string>; spelled: Set<string> } | null> {
    if (!mounted) return null;
    const token = navigation;
    const stale = () => !mounted || token !== navigation;
    // Counted from the saved words themselves, once they are read: the spans' levels are painted from them and can lag
    // behind (a book shown before the saved words were read showed every word as unknown; R20 finding L6).
    await vocabulary.load?.(language);
    await whenMarked();
    if (stale()) return null;
    updatePart();
    const spans = partSpans(typeof atEnd === 'number' ? atEnd : atEnd ? Math.max(0, words.parts.length - 1) : partIndex);
    const found = await wordsByLevel(spans, unaskedContext(), { levelWord: (word) => vocabulary.levelWord(language, word), level: (word) => vocabulary.level(language, word) }, { ...slices, yieldTo: slices?.yieldTo ?? frameYield(0) });
    return found && !stale() ? found : null;
  }

  /** Split again only the blocks of the shown, marked section that hold one of `texts` (section-marking.ts). */
  function splitAgainWhere(texts: readonly string[]): void {
    if (!marker.splitAgainWhere(texts)) return;
    lastUsed = null;
    marked();
    countWords();
  }

  /** Drop the marking and the repaint in progress, and what was found from the spans. */
  function stopMarking(): void {
    marker.stop();
    painter.cancel();
    words = { spans: [], parts: [] };
    partIndex = -1;
    batch(() => {
      marking.value = false;
      markProgress.value = 1;
    });
  }

  /** Every word of the shown section is marked: find its words and parts, and count them. */
  function marked(): void {
    batch(() => {
      marking.value = false;
      markProgress.value = 1;
      divide();
    });
    // Its words are wrapped now, so a paragraph laid out from here on is laid out once.
    void long.layOutRest(navigation);
    const later = marker.takeSplitLater();
    if (later.length > 0) splitAgainWhere(later);
  }

  /** Finish the marking and the repaint now, in one piece, for a caller that needs every word. */
  function settle(): void {
    if (marker.finish()) marked();
    if (painter.finish()) countWords();
    marker.finishChunks();
  }

  /** Resolves when the shown section is marked and painted. */
  async function whenMarked(): Promise<void> {
    for (let job = marker.job() ?? painter.job; job; job = marker.job() ?? painter.job) {
      await job.done;
      // A finished marking job is dropped once the held blocks are back (see markWords).
      await long.puttingBack();
    }
  }

  function updateProgress(): void {
    const count = book.value?.sectionCount ?? 0;
    if (count === 0 || !sectionLengths.value) {
      progress.value = null;
      return;
    }
    const fraction = textFraction();
    progress.value = textProgress(sectionLengths.value, sectionIndex.value, fraction) ?? Math.min(1, (sectionIndex.value + fraction) / count);
  }

  /**
   * How far through the shown section the place is, by its text: the characters before the first word on screen, out
   * of the section's text. Rows the app draws between the text (a part's end, a chapter's end, a title page) take room
   * on screen but hold none of the book's text, and how many are drawn changes once a book's chapters are known: by the
   * scroll alone, one place read 25% on the start page and 21% once the book was open again (R23 nina-10). The scroll
   * stands in while there is no word to count from (a section being marked, a page of pictures) and at either edge.
   */
  function textFraction(): number {
    if (!mounted || marker.job() || busy.value || atSectionStart() || atSectionEnd()) return scrollFraction();
    // Nothing laid out (a hidden page): no word is on screen more than another.
    const box = mounted.scroller.getBoundingClientRect();
    if (box.width === 0 && box.height === 0) return scrollFraction();
    const offsets = markedOffsets();
    if (!offsets || offsets.total === 0) return scrollFraction();
    const first = firstVisibleWord(words.spans);
    const at = first ? offsets.of(first) : undefined;
    return at === undefined ? scrollFraction() : Math.min(1, at / offsets.total);
  }

  /** Find the shown section's words and parts, then the part on screen. */
  function divide(): void {
    const spans = mounted ? wordSpans(mounted.view.content) : [];
    const entries = mounted && book.value ? entriesIn(book.value.toc, sectionIndex.value) : [];
    words = { spans, parts: mounted ? sectionParts(mounted.view.content, spans, entries) : [] };
    partIndex = -1;
    updatePart();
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
    partFragment.value = words.parts.length > 1 ? words.parts[index]?.fragment : undefined;
    countWords();
  }

  /** The end that follows `from`: the first part end after it in the text, else the chapter's own end. */
  const endAfter = (from: HTMLElement): HTMLElement | null => (mounted ? (partEndAfter(mounted.view.content, from) ?? mounted.endOffer?.row ?? mounted.end) : null);

  /**
   * Count each word once, however often and in whatever form it appears: marking one word moves a count by one (fix
   * story S10), and the forms of a dictionary word count as that word, as the vocabulary panel's rows do (word-tally.ts).
   */
  function countWords(): void {
    const config = untracked(levels);
    if (!mounted) return void (counts.value = { ...noCounts(config) });
    const shownOf = (span: HTMLElement) => displayLevel(config, Number(span.dataset.level) || 0);
    counts.value = tally.all({ source: [words.spans, partIndex], spans: partSpans(partIndex), keyOf: (word) => vocabulary.levelWord(language, word), counts: isVocabularySpan, shownOf, empty: () => ({ ...noCounts(config) }) });
  }

  /** Count again only the words a mark changed, once their spans show it; everything when that cannot be done. */
  function countChanged(changed: readonly string[]): void {
    const again = mounted ? tally.again([words.spans, partIndex], changed, (word) => marker.spansByWord().get(word)) : null;
    if (again) counts.value = again;
    else countWords();
  }

  /** Show a kept place, and mark its line in the margin when it is inside a section (motion round 3, place-mark.ts). */
  async function showPlace(place: ReadingPlace): Promise<void> {
    const shownHere = await show(place.sectionIndex, { fraction: place.scrollFraction, textOffset: place.textOffset, lineShift: place.lineShift });
    if (shownHere && mounted && place.textOffset !== undefined && place.textOffset > 0) markPlace(mounted.view.content, mounted.scroller, place.textOffset);
  }

  /** The box above the first paragraph (showLead), while it is there. */
  const clearLead = (): void => lead.clear();

  function showBanners(): Promise<void> {
    // As hideBanners: a block above the first paragraph whose section went is taken with it.
    if (mounted && !lead.shown()?.isConnected) clearLead();
    return chapterRows.show();
  }

  /** Hide the chapter rows (chapter-rows.ts); with `rows`, no book is open and the rows go too. */
  function hideBanners(rows = false): void {
    if (!mounted) return;
    chapterRows.hide(rows);
    // The block above the first paragraph stays while its section does (the words marked again, a word list loaded:
    // Bjørn's block before page one went when the analyser arrived); another section, or the book closed, takes it.
    if (rows || !lead.shown()?.isConnected) clearLead();
  }

  async function setLevel(span: HTMLElement, level: Level): Promise<void> {
    // The word the panel chose for it here, while it is in focus (src/app/context-word.ts), else its own.
    // A spelling now read as the word it follows (keepReadingOf, run first) is saved under its own key, which leads
    // there: the followed word's spelling alone may lead on to another word ("pedido", alone usually pedir's).
    const printed = span.dataset.word;
    const follows = span.dataset.follows;
    const word = printed !== undefined && follows !== undefined && forms.readingOf(language, printed) === follows ? printed : (follows ?? printed);
    if (!word) return;
    // An Arabic word is saved without its vowel marks: the word list shows it as first met (src/vocab/shown-forms.ts).
    if (level !== 0 && span.textContent) rememberShownForm(language, word, span.textContent);
    // A German noun is saved in lower case and shown with its capital, as printed inside a sentence (R21, daniel-4).
    if (level !== 0 && span.textContent && capitalisesNouns(language) && !opensSentence(textBefore(span))) rememberNounCapital(language, word, span.textContent);
    await vocabulary.set(language, [{ word, level }]);
  }

  function followLink(href: string): void {
    const b = book.value;
    if (!b) return;
    const location = b.resolve(href, sectionIndex.value);
    if (location) void reader.goTo(location);
    else if (/^https?:/i.test(href)) window.open(href, '_blank', 'noopener');
  }


  /**
   * To the start of the next (1) or previous (-1) part of the section on screen, when the section holds several
   * chapters (a book whose contents point into one file at several places): "Next chapter" follows the contents,
   * not the book's files, which skipped ten stories of one book at once (bug check, 4 Dec). Returns whether it moved.
   */
  function stepPart(dir: 1 | -1): boolean {
    if (!mounted || busy.value || words.parts.length < 2) return false;
    const part = words.parts[partOnScreen() + dir];
    if (!part) return false;
    const target = part.start ?? words.spans[part.from];
    if (!target) return false;
    jumped();
    // The place held since the section opened is let go: paragraphs laid out late (content-visibility) would put it back.
    place.release();
    scrollToStartOf(target);
    holdPlace();
    updateProgress();
    updatePart();
    return true;
  }

  /**
   * The next (1) or previous (-1) section with words, at its start going forward and at its end
   * going back, unless the arrival says otherwise; a press while one is loading does nothing.
   */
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

  const reader: Reader = {
    book,
    sectionIndex,
    busy,
    marking,
    pagesChanged,
    markProgress,
    counts,
    partLabel,
    partFragment,
    progress,
    sectionLengths,
    rtl,
    vertical,
    jumps,

    mount({ scroller, host }) {
      const view = createSectionView(host);
      // A pressed button stays under the finger, so that it can be pressed again (see keepOnScreen); except
      // "Go on to …" under the text, which opens the next chapter at its start, to be read from there.
      // Next goes to the next contents entry: the next part of this section when it has one, else the next section.
      const rows = buildChapterRows(host, view, {
        vertical: () => vertical.value,
        onPrevious: (pressed) => void step(-1, pressed),
        onNext: (pressed) => {
          // Within the section no new section is shown to end the pressed look: it ends here.
          if (stepPart(1)) pressed.keep.removeAttribute('aria-busy');
          else void step(1, pressed);
        },
        onGoOn: ({ keep }) => void readOn(() => reader.nextSection()).finally(() => keep.removeAttribute('aria-busy')),
        chapterEnd,
        chapterStart,
      });
      const { start, end } = rows;
      mounted = { scroller, host, view, ...rows };

      const stopPreview = clickMovesOn ? previewNextLevel(view.content, clickMovesOn, (span) => {
        const now = Number(span.dataset.level) || 0;
        return nextLevelOption ? nextLevelOption(now) : nextLevel(levels(), now);
      }) : () => {};
      const stopGestures = listenForPageGestures(view.content, {
        onTap: (span, finger) => {
          if (onTapWord?.(span, finger)) return;
          // A name or a grammar word has no status to change; a long press still defines it.
          if (!isVocabularySpan(span)) return;
          lastUsed = span;
          void reader.cycle(span);
        },
        onDefine,
        ...(onSelect && { onSelect }),
        ...(onSelectCancel && { onSelectCancel }),
        ...(onExtend && { onExtend }),
        ...(onTapNear && { onTapNear }),
        ...(onRingStart && { onRingStart: (span: HTMLElement, x: number, y: number) => isVocabularySpan(span) && onRingStart(span, x, y) }),
        ...(onRingMove && { onRingMove }),
        ...(onRingEnd && { onRingEnd }),
        // The edge the text runs towards pages forward.
        onEdgeTap: (edge) => void (edge === forwardEdge(rtl.value, vertical.value) ? reader.pageForward() : reader.pageBack()),
        onLink: followLink,
      }, () => scroller.getBoundingClientRect(), gestureScheme);
      // Vertical text's pages follow the screen's shape; a section shown while the reading screen was hidden gets its
      // pages once the screen shows.
      const stopPagedScreen = watchScreenShape(scroller, () => pages?.measure(), () => {
        if (pages || !vertical.value) return;
        applyPages();
        (pages as VerticalPages | null)?.measure();
      });
      const stopWatching = watchScroller(scroller, {
        vertical: () => vertical.value,
        firstWord: () => firstVisibleWord(words.spans),
        ...(inFocus && { inFocus }),
        onScrolled: () => {
          updateProgress();
          updatePart();
        },
        onRested: layOutPassed,
      }, view.content);
      const unsubscribe = vocabulary.subscribe((change) => {
        if (change.language !== language || !mounted) return;
        painter.repaint(change.all ? [...marker.spansByWord().keys()] : [...change.entries.map((entry) => entry.word), ...(change.forms ?? [])], !change.all && !change.moved && !change.merged);
      });
      const stopChunks = chunks?.subscribe((changed, words) => {
        if (changed === language) marker.rechunk(words);
      });
      const stopRange = keepScrollInRange(scroller, host, () => vertical.value);
      render();

      return () => {
        stopRange();
        if (shown) shown.arrival = { fraction: scrollFraction(), textOffset: firstWordOffset(), lineShift: firstWordShift() };
        stopWatching();
        pages?.stop();
        pages = null;
        stopPagedScreen();
        scroller.style.writingMode = '';
        delete scroller.dataset.writing;
        delete host.dataset.writing;
        delete host.dataset.chapterRows;
        stopGestures();
        stopPreview();
        unsubscribe();
        stopChunks?.();
        place.release();
        stopMarking();
        long.stopAhead();
        long.farText()?.stop();
        start.remove();
        end.remove();
        view.clear();
        mounted = null;
        lastUsed = null;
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
      search.forget();
      lastUsed = null;
      lengths.stop();
      sectionLengths.value = null;
      if (at) await showPlace(at);
      else await show(search.withWords(0, 1).then((index) => index ?? 0), 'top');
      // Measured after the book is shown, so that the first section is not kept waiting.
      if (book.value === newBook && !sectionLengths.value && !lengths.measuring()) lengths.measure(newBook);
    },

    close() {
      stopMarking();
      navigation++;
      lengths.stop();
      sectionLengths.value = null;
      book.value?.close();
      shown = null;
      lastUsed = null;
      mounted?.view.clear();
      hideBanners(true);
      partIndex = 0;
      batch(() => {
        book.value = null;
        sectionIndex.value = 0;
        busy.value = false;
        counts.value = noCounts(untracked(levels));
        partLabel.value = null;
        partFragment.value = undefined;
        progress.value = null;
        rtl.value = false;
        applyLayout();
      });
    },

    setLanguage(newLanguage, texts) {
      const same = newLanguage === language;
      language = newLanguage;
      search.forget();
      if (!mounted || !shown) return;
      if (same && texts) {
        // A section still being marked is finished first, not marked anew from its start (23 Dec 2026).
        if (!marking.value && !busy.value) return splitAgainWhere(texts);
        return marker.splitLater(texts);
      }
      // The spans are replaced, so a remembered tap would point at nothing.
      lastUsed = null;
      stopMarking();
      const { content } = mounted.view;
      content.lang = shownLanguageTag(language, shown.section.html);
      setDefaultDirection(content, language);
      const first = content.firstElementChild;
      rtl.value = first !== null && getComputedStyle(first).direction === 'rtl';
      marker.markWords({ again: true });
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
      // Vertical pages are measured from the text drawn: every paragraph comes back (far-text.ts).
      long.farText()?.stop();
      verticalText = on;
      applyLayout();
      if (!mounted || !shown) return;
      if (anchor?.scrollIntoView) scrollToStartOf(anchor);
      else scrollTo({ fraction });
      void showBanners();
      updateProgress();
      updatePart();
    },

    async goTo({ sectionIndex: index, fragment }) {
      if (shown && mounted && index === sectionIndex.value && !busy.value) {
        jumped();
        scrollTo(fragment ? { fragment } : 'top');
        // Now, not on the next scroll frame: whoever jumped (Back to my place) reads where the reader landed.
        updateProgress();
        updatePart();
        return;
      }
      await show(index, fragment ? { fragment } : 'top');
    },

    async returnTo(place) {
      await showPlace(place);
    },

    async revealWord({ sectionIndex: index, word, nth }) {
      const here = shown && mounted && index === sectionIndex.value && !busy.value;
      if (here) jumped();
      if (!here && !(await show(index, 'top'))) return;
      settle();
      if (!mounted) return;
      const spans = wordSpans(mounted.view.content).filter((span) => span.dataset.word === word);
      const span = spans[nth] ?? spans[0];
      if (!span) return;
      place.release();
      layOutBefore(span);
      span.scrollIntoView?.({ block: 'center' });
      // Where the book now is, at once: a jump that waits for the scroll event would seem to have read on from
      // where it landed, and Back to my place would let the place left go (R21, graham-7).
      updateProgress();
      for (const old of mounted.view.content.querySelectorAll(`.${FOUND_CLASS}`)) old.classList.remove(FOUND_CLASS);
      span.classList.add(FOUND_CLASS);
      const scroller = mounted.scroller;
      const unmark = () => {
        span.classList.remove(FOUND_CLASS);
        scroller.removeEventListener('pointerdown', unmark, true);
      };
      scroller.addEventListener('pointerdown', unmark, true);
    },

    nextSection() {
      return stepPart(1) ? Promise.resolve() : step(1);
    },

    previousSection() {
      return step(-1);
    },

    async pageForward() {
      notePageTurn();
      if (pages) {
        if (!pages.forward()) await readOn(() => reader.nextSection());
        return;
      }
      const scroller = mounted?.scroller;
      const a = axis();
      if (scroller && a.offset(scroller) < a.range(scroller) - END_SLACK_PX) {
        a.scrollBy(scroller, a.screen(scroller) - SCREEN_OVERLAP_PX - (coveredAtEnd?.(scroller) ?? 0), smoothScroll());
      } else {
        await readOn(() => reader.nextSection());
      }
    },

    async pageBack() {
      notePageTurn();
      if (pages) {
        if (!pages.back()) await readOn(() => reader.previousSection());
        return;
      }
      const scroller = mounted?.scroller;
      const a = axis();
      if (scroller && a.offset(scroller) > END_SLACK_PX) {
        a.scrollBy(scroller, -(a.screen(scroller) - SCREEN_OVERLAP_PX), smoothScroll());
      } else {
        await readOn(() => reader.previousSection());
      }
    },

    placeInSection() {
      return textFraction();
    },

    position() {
      const place: ReadingPlace = { sectionIndex: sectionIndex.value, scrollFraction: scrollFraction() };
      // Read from the page only once the section on screen is the one counted.
      const textOffset = shown && mounted && !busy.value ? firstWordOffset() : shown && typeof shown.arrival === 'object' && 'fraction' in shown.arrival ? shown.arrival.textOffset : undefined;
      if (textOffset !== undefined) place.textOffset = textOffset;
      const lineShift = textOffset !== undefined && shown && mounted && !busy.value ? firstWordShift() : shown && typeof shown.arrival === 'object' && 'fraction' in shown.arrival ? shown.arrival.lineShift : undefined;
      if (textOffset !== undefined && lineShift !== undefined && lineShift !== 0) place.lineShift = lineShift;
      return place;
    },

    charsPerScreen: () => screens.charsPerScreen(),
    screensLeft: () => screens.screensLeft(),
    sectionScreens: (index) => screens.sectionScreens(index),

    screenSpan() {
      if (!mounted || !shown || busy.value) return null;
      const total = markedOffsets()?.total ?? mounted.view.content.textContent?.length ?? 0;
      if (total === 0) return null;
      const share = (node: Node) => Math.min(1, offsetOf(node) / total);
      const seen = reader.wordsOnScreen();
      const first = seen[0]?.span;
      const last = seen.at(-1)?.span;
      if (!last && lead.shown() !== null && !atSectionEnd()) return null;
      const from = atSectionStart() || !first ? 0 : share(first);
      const to = atSectionEnd() || !last ? 1 : Math.min(1, (offsetOf(last) + (last.textContent?.length ?? 0)) / total);
      const parts = words.parts.length > 1 ? words.parts.map((part) => ({ fragment: part.fragment ?? null, from: part.start ? share(part.start) : 0 })) : [];
      return { sectionIndex: sectionIndex.value, from, to: Math.max(from, to), parts };
    },

    async markSectionKnown(atEnd: boolean | number = false) {
      const lang = language;
      const found = await partWordsByLevel(atEnd);
      if (!found) return { previous: [], kept: 0, count: 0 };
      const { unknown, kept } = found;
      const previous = unknown.size === 0 ? [] : await vocabulary.set(lang, [...unknown].map((word) => ({ word, level: KNOWN })));
      return { previous, kept: kept.size, count: unknown.size };
    },

    async countSectionUnknown(atEnd: boolean | number = false) {
      return (await partWordsByLevel(atEnd))?.unknown.size ?? 0;
    },

    async unknownWordsIn(atEnd: boolean | number = false) {
      return (await partWordsByLevel(atEnd))?.spelled ?? new Set<string>();
    },

    sectionWords: () => [...marker.spansByWord().keys()],

    whenMarked,

    mayMarkUnasked(span) {
      return markableUnasked(span, unaskedContext());
    },

    showLead: (draw) => lead.show(draw),

    firstWordOnScreen() {
      return firstVisibleWord(shownSpans());
    },

    holdPlace: (at) => holdPlace(at?.textOffset, at?.lineShift),
    holdWord: (word) => place.holdWord(word),
    placeOnScreen: () => (mounted && followWidth(mounted.scroller), placeOf(firstWordOffset(), firstWordShift)),

    wordsOnScreen() {
      if (!mounted) return [];
      const box = mounted.scroller.getBoundingClientRect();
      if (box.width === 0 && box.height === 0) return [];
      const spans = shownSpans();
      const first = firstVisibleWord(spans);
      const shown: { span: HTMLElement; at: number }[] = [];
      // The scroller's box is read once, not again for each word: a laptop's screen holds hundreds of words.
      for (let i = first ? spans.indexOf(first) : spans.length; i < spans.length && insideBox(box, spans[i]!); i++) shown.push({ span: spans[i]!, at: i });
      return shown;
    },
    markedWordsFrom(from, count) {
      const spans = shownSpans();
      const at = spans.indexOf(from);
      return at < 0 ? [] : spans.slice(at, at + count);
    },

    cycle(span) {
      const now = Number(span.dataset.level) || 0;
      return setLevel(span, nextLevelOption ? nextLevelOption(now) : nextLevel(levels(), now));
    },

    setLevel,

    firstStop(rule: StopRule = 'not-known') {
      if (!mounted) return null;
      // The mode walks every word of the part: the marking is finished first.
      settle();
      const used = lastUsed?.isConnected && onScreen(lastUsed) ? stopFromWord(lastUsed, rule) : null;
      const span = used && onScreen(used) ? used : stopFromWord(firstVisibleWord(words.spans), rule);
      return span ? { span, onScreen: onScreen(span) } : null;
    },

    stepsStartAt(span) {
      lastUsed = span;
    },

    scrollToEndAfter(from) {
      if (!mounted) return;
      const end = endAfter(from);
      if (!end) return;
      layOutBefore(end);
      const along = (rect: DOMRect) => (vertical.value ? -rect.right : rect.top);
      const screenStart = along(mounted.scroller.getBoundingClientRect());
      const toEnd = along(end.getBoundingClientRect()) - screenStart;
      const toWord = along(from.getBoundingClientRect()) - screenStart - ROOM_ABOVE_WORD;
      const by = Math.min(toEnd, toWord);
      if (by > 0) axis().scrollBy(mounted.scroller, by, smoothScroll());
    },

    leadControls(onScreen = false) {
      const leadHost = lead.shown();
      if (!mounted || !leadHost?.isConnected) return [];
      return pressable([...(leadHost.shadowRoot?.querySelectorAll<HTMLElement>('button, a[href]') ?? [])], mounted.scroller, onScreen);
    },

    endControls(onScreen = false) {
      if (!mounted) return [];
      const { endOffer, end, scroller } = mounted;
      return pressable([...(endOffer?.row.querySelectorAll<HTMLElement>('button, a[href]') ?? []), end], scroller, onScreen);
    },

    wordBeside(from, dir, rule: StopRule = 'not-known') {
      // While marking, walked to on the page, marking only the blocks between (marking-left.ts); else marking is finished.
      const left = marker.left();
      const view = left ? mounted?.view : undefined;
      const walked = view && left && stepWhileMarking(left, view.content, from, dir, rule, (node) => view.holds(node), () => view.putBack(PUT_BACK_CHARS));
      if (walked !== undefined) return walked ? { span: walked, onScreen: onScreen(walked) } : null;
      settle();
      const span = stopBeside(from, dir, rule);
      return span ? { span, onScreen: onScreen(span) } : null;
    },

    wordOnLine(from, dir, rule: StopRule = 'not-known', column = from) {
      settle();
      const around = stopAround(from);
      const span = around && wordOnAdjacentLine(words.spans, around, dir, vertical.value, rule, column);
      return span ? { span, onScreen: onScreen(span) } : null;
    },

    async crossFrom(from, dir, rule: StopRule = 'not-known') {
      settle();
      const around = partAround(from);
      if (!around) return null;
      const inSection = stopFrom(around.part + dir, dir, rule);
      if (inSection) return inSection;
      // On to the next section that has a stop; none: nothing is shown, and the mode stays on its word.
      const target = search.withStop(sectionIndex.value + dir, dir, rule);
      const shownNow = await readOn(() => show(target, dir === 1 ? 'top' : 'bottom'));
      if (!shownNow || !mounted) return null;
      settle();
      return stopFrom(dir === 1 ? 0 : words.parts.length - 1, dir, rule);
    },

    finishMarking: settle,
  };
  // Another configuration shows some words as another level: the counts follow.
  if (levelSetting) {
    effect(() => {
      void levelSetting.value;
      untracked(countWords);
    });
  }
  if (verticalFor) {
    effect(() => {
      const open = book.value;
      const on = open ? verticalFor(open) : false;
      untracked(() => reader.setVerticalText(on));
    });
  }
  if (layout) {
    // Runs as the setting changes, before the page is drawn with it: the first word on screen is still the reader's.
    let first = true;
    effect(() => {
      void layout.value;
      if (first) first = false;
      // Held by its place in the text, not by its word on screen: the words may be drawn again in the new layout,
      // and a word let go of then left the top line half hidden (place-events, smaller text on a phone).
      else untracked(holdPlaceForSize);
    });
  }
  return reader;
}
