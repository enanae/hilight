/**
 * The reader: shows the open book one spine section at a time in a host
 * element inside a scroll container, keeps the word colours in step with the
 * vocabulary, and turns gestures and commands into navigation and grades.
 */
import { rememberNounCapital, rememberShownForm } from "../vocab/shown-forms";
import { capitalisesNouns } from "../text/word-key";
import { opensSentence } from "../dictionary/casing";
import { textBefore } from "../dictionary/fetch-ahead-page";
import {
  batch,
  effect,
  signal,
  untracked,
  type ReadonlySignal,
} from "@preact/signals-core";
import { blockOf, type TextRun } from "../text/blocks";
import { chunkBlock, unwrapChunks, DRAWN_SELECTOR } from "../phrases/chunks";
import type { ChunkSource } from "../phrases/recognise";
import { tokenizeBlock } from "../text/book-text";
import {
  DEFAULT_LEVELS,
  displayLevel,
  nextLevel,
  type LevelConfig,
} from "../levels/config";
import {
  KNOWN,
  UNKNOWN,
  type Book,
  type BookLocation,
  type Level,
  type Section,
  type TocItem,
  type WordLevel,
} from "../types";
import type { Vocabulary } from "../vocab/vocabulary";
import { forwardEdge, linePosition, scrollAxis, smoothScroll } from "./axis";
import { startVerticalPages, type VerticalPages } from "./vertical-pages";
import {
  listenForWordGestures,
  type GestureScheme,
  type WordGestureHandlers,
} from "./gestures";
import {
  isVocabularySpan,
  markRun,
  unwrapWords,
  wordRuns,
  wordSpans,
} from "./highlighter";
import { firstWordOnScreen, isOnScreen, runsNearScreen } from "./screen-words";
import { watchScroller } from "./scroller-watch";
import {
  clearPartEnds as clearPartEndBoxes,
  goOnLabel,
  placePartEnds as placePartEndsIn,
  placeStartNote as placeStartNoteIn,
} from "./chapter-marks";
import { insideSentence, markableUnasked } from "./unasked";
import { entriesIn, partAt, sectionParts, type Part } from "./parts";
import {
  appText,
  createSectionView,
  partEndBox,
  type SectionView,
} from "./section-view";
import {
  afterFrame,
  frameStep,
  runSliced,
  whenIdle,
  type SliceOptions,
  type SlicedJob,
} from "./slices";
import {
  measureSections,
  textProgress,
  type TextLengthStore,
} from "./text-lengths";
import { stopsAt, wordOnAdjacentLine } from "./word-stops";
import { layOutUpTo } from "./late-layout";
import { guessedText, paragraphText } from "./guessed-text";
import { readStored, writeStored } from "../storage";
import {
  textBoxAt,
  textOffsetOf,
  textOffsets,
  textPointAt,
  type TextOffsets,
} from "./text-place";
import { isRightToLeft } from "../text/script";
import { canAnimate, motionEase, motionMs, motionToken } from "../motion";
import { notePageTurn } from "./page-turns";

export interface ReaderElements {
  scroller: HTMLElement;
  host: HTMLElement;
}

export interface ReaderOptions {
  /** The saved levels: read per word, set by a tap or a key, and heard when they change; loaded before words are counted. */
  vocabulary: Pick<Vocabulary, "level" | "levelWord" | "set" | "subscribe"> &
    Partial<Pick<Vocabulary, "load">>;
  /**
   * Whether a printed word is an ordinary word of the language (see unasked.ts): a word printed with a capital
   * everywhere that is not one looks like a name, which the app never marks on its own. Every word when absent.
   */
  ordinaryWord?(language: string, printed: string): boolean;
  /** Called when the reader asks for a word's definition (long press, right-click). */
  onDefine(span: HTMLElement, byRightClick?: boolean): void;
  /** A drag across words, Shift+click, and a drag the browser took over (see WordGestureHandlers). */
  onSelect?: WordGestureHandlers["onSelect"];
  onSelectCancel?: WordGestureHandlers["onSelectCancel"];
  onExtend?: WordGestureHandlers["onExtend"];
  /** A finger tap just beside a word (see WordGestureHandlers): returns whether it was taken. */
  onTapNear?: WordGestureHandlers["onTapNear"];
  /**
   * Whether a book that asks for vertical text is shown that way (story V4: the reader's choice for that book, else
   * yes). Read in an effect, so the signals it reads are followed; the reader follows it (see setVerticalText).
   */
  verticalFor?: (book: Book) => boolean;
  /** A tap on a word, before the reader changes its level: returns true when it took the tap (the word-by-word mode moves there). */
  onTapWord?(span: HTMLElement, finger: boolean): boolean;
  /** The ring of levels (see WordGestureHandlers): offered only for a word with a level (not a name or a grammar word). */
  onRingStart?: WordGestureHandlers["onRingStart"];
  onRingMove?: WordGestureHandlers["onRingMove"];
  onRingEnd?: WordGestureHandlers["onRingEnd"];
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
  slices?: Pick<SliceOptions, "budgetMs" | "yieldTo" | "now">;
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
  part?(
    box: HTMLElement,
    at: { sectionIndex: number; part: number; label: string | null } | null,
  ): void;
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
  setLanguage(language: string): void;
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
  revealWord(at: {
    sectionIndex: number;
    word: string;
    nth: number;
  }): Promise<void>;
  nextSection(): Promise<void>;
  previousSection(): Promise<void>;
  /** Scroll one screen (with 40 px overlap), or move to the next / previous section at the end. */
  pageForward(): Promise<void>;
  pageBack(): Promise<void>;
  /** Where the reader is, for saving. */
  position(): ReadingPlace;
  /** The shown section's text on screen (see ScreenSpan), or null while a section loads or nothing is laid out. */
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
  markSectionKnown(
    atEnd?: boolean | number,
  ): Promise<{ previous: WordLevel[]; kept: number; count: number }>;
  /**
   * How many different words markSectionKnown would change now; 0 when another section was shown meanwhile.
   * With atEnd, in the section's last part (the one its end follows) wherever the page is.
   */
  countSectionUnknown(atEnd?: boolean | number): Promise<number>;
  /** The words, as written on the page's spans, that markSectionKnown would change now (SF5: Sort them first). */
  unknownWordsIn(atEnd?: boolean | number): Promise<Set<string>>;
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
  /** Keep the first word on screen at the top through a reflow about to happen (the page rewrapped narrower or wider). */
  holdPlace(): void;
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
   * Where the word-by-word mode starts: the word last tapped if it is still on
   * screen and one it stops at, else the first word on screen it stops at (see
   * stopsAt; `includeKnown` adds known words), else the next one after the
   * screen. Null when the section has none from there on.
   */
  firstStop(
    includeKnown?: boolean,
  ): { span: HTMLElement; onScreen: boolean } | null;
  /**
   * The buttons under the shown chapter's text, in the order they show: the chapter's or the book's end
   * (ReaderOptions.chapterEnd) and "Go on to …"; with `onScreen`, only those on screen. They stay out of the browser's
   * Tab order (Shift+Tab from the text would jump there); the shortcuts take Tab to them (shortcuts.ts).
   */
  endControls(onScreen?: boolean): HTMLElement[];
  /**
   * The word after (dir 1) or before (dir -1) `from` that the word-by-word mode
   * stops at, in the part (chapter) that holds `from`, and whether it is on screen.
   * Null at the part's end, or when `from` is not a word of the shown section.
   */
  wordBeside(
    from: HTMLElement,
    dir: 1 | -1,
    includeKnown?: boolean,
  ): { span: HTMLElement; onScreen: boolean } | null;
  /** The same on the next (dir 1) or previous (dir -1) line, nearest along the line; in vertical text a line is a column. */
  wordOnLine(
    from: HTMLElement,
    dir: 1 | -1,
    includeKnown?: boolean,
  ): { span: HTMLElement; onScreen: boolean } | null;
  /**
   * Past the end (dir 1) or start (dir -1) of the part that holds `from`: the
   * first (last) word to stop at in the next (previous) part of the section
   * with one, else in the neighbouring section, which is shown. Returns that
   * word and the label of its part, or null when there is none.
   */
  crossFrom(
    from: HTMLElement,
    dir: 1 | -1,
    includeKnown?: boolean,
  ): Promise<{ span: HTMLElement; label: string | null } | null>;
  /** Mark every word of the shown section now, in one piece (a caller that needs every span). */
  finishMarking(): void;
}

/**
 * Where to scroll once a section is shown. `keep`: the chapter button just pressed back where it
 * was on screen (`line`, see linePosition), so that it can be pressed again without moving.
 */
type Arrival =
  | "top"
  | "bottom"
  | { fragment: string }
  | { fraction: number; textOffset?: number }
  | { keep: HTMLElement; line: number };

const SCREEN_OVERLAP_PX = 40;
/** The screens on which vertical text turns whole pages (story VR7): phones, as the foot margin (style.css). */
const PAGED_SCREEN = "(max-width: 599px)"; // as PAGED_SCREEN in app/vertical-foot.ts
/** Scroll positions this close to an end count as at the end. */
const END_SLACK_PX = 5;
/** How long a restored place is kept while the page settles (see holdPlace). */
const HOLD_PLACE_MS = 3000;
/**
 * Marks a word revealed from a word's page (revealWord, book-words.css) until the reader's next step in the book: a
 * press on the page, or another word revealed. A mark that faded on a timer was gone before readers found it (R21,
 * graham-8), and a message lasts until the next step (style guide 2.7).
 */
const FOUND_CLASS = "hl-found";
/** A section with more HTML than this (about 3,000 words) is shown a frame after it is read, and its words are marked in slices. */
const LONG_SECTION_CHARS = 20_000;
/** The fewest screens a section fills for its text to be measured by (see charsPerScreen). */
const MEASURED_SCREENS = 2;
/**
 * Once text this many screens long is measured at a layout, the measure of charsPerScreen stays while the layout
 * does: a page is then the same length in every chapter, and Contents' counts do not change from one visit to the next.
 */
const SETTLED_SCREENS = 6;
/** Where the settled measure of charsPerScreen is stored, for the book and layout it was taken at (see keepMeasure). */
const PAGE_MEASURE_KEY = "hilight-page-measure";
/** A book, as told apart from others when stored. */
const bookKey = (b: Book): string =>
  `${b.title}\u0000${b.author}\u0000${b.sectionCount}`;
/** Characters of text a long section opened at its top shows before the rest is laid out: the screen and the next, at small text on a computer. */
const FIRST_SHOWN_CHARS = 10_000;
/** Characters of text put back into the layout each frame after the first screens of a long section are drawn (in browsers without content-visibility). */
const PUT_BACK_CHARS = 15_000;
/** Level changes to at most this many spans are painted at once; more are painted in slices. */
const PAINT_AT_ONCE = 2000;

/**
 * On a laptop, the word under the pointer wears the level a click will give it, faintly (R21 design A, after A3's
 * study: "the third click goes back to Unknown, which is no longer a surprise once the next level is shown"). The
 * level is set as data-next (book-words.css draws it); a click puts it away until the pointer leaves the word, so the
 * level the click gave shows unhidden. Returns a function that stops.
 */
function previewNextLevel(
  content: HTMLElement,
  clickMovesOn: () => boolean,
  next: (span: HTMLElement) => Level,
): () => void {
  let clicked: HTMLElement | null = null;
  const wordAt = (event: Event): HTMLElement | null => {
    const target =
      event.target instanceof Element
        ? event.target.closest<HTMLElement>(".hl-word")
        : null;
    return target && isVocabularySpan(target) && target.dataset.word
      ? target
      : null;
  };
  const onOver = (event: PointerEvent) => {
    if (event.pointerType !== "mouse") return;
    const span = wordAt(event);
    if (!span || span === clicked || !clickMovesOn()) return;
    span.dataset.next = String(next(span));
  };
  const onOut = (event: PointerEvent) => {
    const span = wordAt(event);
    if (!span) return;
    if (
      event.relatedTarget instanceof Node &&
      span.contains(event.relatedTarget)
    )
      return;
    delete span.dataset.next;
    if (span === clicked) clicked = null;
  };
  const onDown = (event: PointerEvent) => {
    const span = wordAt(event);
    if (!span) return;
    delete span.dataset.next;
    clicked = span;
  };
  content.addEventListener("pointerover", onOver);
  content.addEventListener("pointerout", onOut);
  content.addEventListener("pointerdown", onDown);
  return () => {
    content.removeEventListener("pointerover", onOver);
    content.removeEventListener("pointerout", onOut);
    content.removeEventListener("pointerdown", onDown);
    for (const span of content.querySelectorAll<HTMLElement>(
      ".hl-word[data-next]",
    ))
      delete span.dataset.next;
  };
}

/** Past this many spans a change is not drawn word by word: a whole chapter marked at once is told by its message. */
const DRAW_AT_MOST = 200;
/** The class that draws a word's new mark on it (book-words.css, .hl-word-drawn). */
export const DRAWN_CLASS = "hl-word-drawn";

/**
 * The word's new mark draws itself on, left to right, in one --dur-fast stroke (R21 design A, "the word shows it"):
 * the eye sees where the change happened. Started again when the same word changes twice in a row; nothing moves with
 * reduced motion (book-words.css).
 */
function drawMarks(spans: HTMLElement[]): void {
  if (spans.length === 0) return;
  for (const span of spans) span.classList.remove(DRAWN_CLASS);
  // One style flush for all of them, so that a word drawn a moment ago starts again.
  void spans[0]!.offsetWidth;
  for (const span of spans) {
    span.classList.add(DRAWN_CLASS);
    span.addEventListener(
      "animationend",
      () => span.classList.remove(DRAWN_CLASS),
      { once: true },
    );
  }
}
/** Spans painted per frame in a sliced repaint: the style work of a changed span, not the script, is the cost. */
const PAINT_STEP = 1000;
/** Words read per step while Mark known collects the unknown words of a long part. */
const COLLECT_STEP = 2000;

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
/**
 * Runs the text right to left when the book's language is written so. Many Arabic books set no direction of their
 * own (the browser would then lay them out left to right); a section's own dir="ltr" or dir="rtl" still wins.
 */
function setDefaultDirection(content: HTMLElement, language: string): void {
  if (isRightToLeft(language)) content.dir = "rtl";
  else content.removeAttribute("dir");
}

export function sectionNoun(book: Book | null): "chapter" | "section" {
  return book && tocSize(book.toc) < book.sectionCount / 5
    ? "section"
    : "chapter";
}

export function createReader({
  vocabulary,
  onDefine,
  onSelect,
  onSelectCancel,
  onExtend,
  onTapNear,
  verticalFor,
  onTapWord,
  onRingStart,
  onRingMove,
  onRingEnd,
  gestureScheme,
  coveredAtEnd,
  inFocus,
  textLengths,
  levels: levelSetting,
  nextLevel: nextLevelOption,
  clickMovesOn,
  slices,
  frame: drawFrame = afterFrame,
  chunks,
  layout,
  chapterEnd,
  chapterStart,
  ordinaryWord = () => true,
}: ReaderOptions): Reader {
  const levels = () => levelSetting?.value ?? DEFAULT_LEVELS;
  const book = signal<Book | null>(null);
  const sectionIndex = signal(0);
  const busy = signal(false);
  const marking = signal(false);
  const markProgress = signal(1);
  const counts = signal<WordCounts>(noCounts(levels()));
  const partLabel = signal<string | null>(null);
  const partFragment = signal<string | null | undefined>(undefined);
  const progress = signal<number | null>(null);
  const rtl = signal(false);
  const vertical = signal(false);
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
  const readOn = <T>(move: () => T): T => {
    readingOn = true;
    try {
      return move();
    } finally {
      readingOn = false;
    }
  };

  let language = "";
  /** The reader's setting; the book decides whether it applies. */
  let verticalText = false;
  let shown: { section: Section; arrival: Arrival } | null = null;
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
  /** Per section of the open book: whether it has anything to read or look at. */
  let hasContentCache = new Map<number, Promise<boolean>>();
  /** Characters of text per section of the open book, once measured; the measuring in progress. */
  const sectionLengths = signal<readonly number[] | null>(null);
  let measuring: AbortController | null = null;
  /** The word last tapped, where the word-by-word mode starts. */
  let lastTapped: HTMLElement | null = null;
  /** The shown section's word spans in document order, and its parts as ranges of them; rebuilt with the spans. */
  let words: { spans: HTMLElement[]; parts: Part[] } = { spans: [], parts: [] };
  /** The part on screen. */
  let partIndex = 0;
  /** The marking of the shown section's words that is still running, and the level repaint that is (see repaint). */
  let markJob: SlicedJob | null = null;
  let paintJob: SlicedJob | null = null;
  /** The shown section's word spans (every piece) by word, filled as they are made (see markWords). */
  let spansByWord = new Map<string, HTMLElement[]>();
  /** The next / previous section press being loaded; a second press meanwhile does nothing. */
  let stepping: Promise<void> | null = null;
  /** Stops keeping a restored place (see holdPlace). */
  let releasePlace: (() => void) | null = null;
  /** The measure of charsPerScreen kept (see keepMeasure): for a book, at a layout, over so many screens of text. */
  let measure: {
    book: Book;
    layout: string;
    perScreen: number;
    screens: number;
  } | null = null;
  /** Done when every block of the shown section is in the layout (see putBackHeld). */
  let puttingBack: Promise<void> = Promise.resolve();

  /**
   * After a place is restored by its fraction (a reload, an update), keep the
   * first word on screen where it is while the page settles, for HOLD_PLACE_MS
   * or until the reader scrolls, taps or presses a key. A web font that
   * arrives after the place is set, or any other late change of layout, moves
   * the text under a fixed offset; Chrome's scroll anchoring makes up for it,
   * Safari has none, and the same fraction then shows other lines.
   * A place at the very end of the section (a reload there, or a step back
   * into the previous section) keeps the end in view instead, with the row of
   * chapter buttons under the text: keeping the first word there let a
   * reflow push the text and that row down off the screen.
   */
  function holdPlace(textOffset?: number): void {
    releasePlace?.();
    if (!mounted || !laidOut()) return;
    const { scroller, view } = mounted;
    // A restored place is its word: held by its text (which outlives the marking of words), so that a late font that
    // rewraps the lines keeps that word's line at the top, not the line before it.
    const placeBox = () =>
      textOffset === undefined ? null : textBoxAt(view.content, textOffset);
    // A restored word near the end of a section whose end is not drawn yet (the chapter's end card comes a frame
    // later) is held too: the scroll stops short at the end meanwhile, which is not the reader's place (bug check, 4 Dec:
    // after an update, the page opened at the chapter's end). It is brought to the top once there is room.
    const restored = textOffset !== undefined && placeBox() !== null;
    // The words on screen are marked between the scroll to the place and this hold. Without scroll anchoring (Safari)
    // that can move the place down by several lines (place:reopenedBookShowsTheSameFirstWordWithoutScrollAnchoring,
    // 786 px at 22 px text), so the place is put back at the top before its line is taken.
    if (restored) scrollToText(textOffset);
    // A place at the section's first character is its start, with the row above the text: the page stays at its top
    // as the section is drawn. It is not its end, though a section not drawn yet is at both (a starter book opened on
    // its first story went to the story's end once the chapter's end card was drawn below it, Mac run of 6 Dec).
    if (textOffset === 0) return axis().setOffset(scroller, 0);
    // A place given by its text before that text is laid out: brought to the top once it is.
    const waiting = textOffset !== undefined && !restored;
    const atEnd = !restored && !waiting && atSectionEnd();
    const word = atEnd || waiting ? null : firstVisibleWord();
    if (!atEnd && !word && !restored && !waiting) return;
    const held = () => placeBox() ?? word?.getBoundingClientRect() ?? null;
    const lineOf = () => {
      const box = held();
      return box ? linePosition(box, vertical.value).line : 0;
    };
    const at = lineOf();
    const short = restored && atSectionEnd();
    const keep = () => {
      const a = axis();
      if ((short || waiting) && placeBox()) return scrollToText(textOffset!);
      if (waiting) return;
      if (atEnd) {
        if (a.range(scroller) - a.offset(scroller) >= 1)
          a.setOffset(scroller, a.range(scroller));
        return;
      }
      if (placeBox() === null && !word?.isConnected) return release();
      const moved = lineOf() - at;
      if (Math.abs(moved) >= 1)
        a.setOffset(scroller, a.offset(scroller) + moved);
    };
    // Where the hold left the page. A scroll far from it (more than half a screen) was made by something else: a jump
    // to a link, the next part, a word revealed. That is the new place: holding the old one would take the page back
    // there as paragraphs laid out late (content-visibility) change the text's height.
    let left = axis().offset(scroller);
    const keepHere = () => {
      keep();
      left = axis().offset(scroller);
    };
    const onScroll = () => {
      const half =
        (vertical.value ? scroller.clientWidth : scroller.clientHeight) / 2;
      if (Math.abs(axis().offset(scroller) - left) > half) release();
    };
    scroller.addEventListener("scroll", onScroll, { passive: true });
    const resized =
      typeof ResizeObserver === "undefined"
        ? null
        : new ResizeObserver(keepHere);
    resized?.observe(view.content);
    // The chapter's end is drawn once its words are counted: a place at the end stays at the end below it.
    if (mounted.endOffer) resized?.observe(mounted.endOffer.row);
    void document.fonts?.ready.then(() => {
      if (releasePlace === release) keepHere();
    });
    const inputs = ["pointerdown", "wheel", "keydown", "touchstart"] as const;
    const timer = setTimeout(() => release(), HOLD_PLACE_MS);
    function release(): void {
      if (releasePlace !== release) return;
      releasePlace = null;
      clearTimeout(timer);
      resized?.disconnect();
      scroller.removeEventListener("scroll", onScroll);
      for (const type of inputs)
        scroller.removeEventListener(type, release, true);
    }
    for (const type of inputs)
      scroller.addEventListener(type, release, {
        capture: true,
        passive: true,
      });
    releasePlace = release;
  }

  function hasContent(b: Book, index: number): Promise<boolean> {
    let result = hasContentCache.get(index);
    if (!result) {
      const locale = language;
      result = b.textBlocks(index).then(async (blocks) => {
        if (
          blocks.some((block) =>
            tokenizeBlock(block, locale).some((t) => t.isWord),
          )
        )
          return true;
        // A page that is only a picture (a cover, a photo, a map) is worth stopping at.
        return /<(img|image|svg)\b/i.test((await b.section(index)).html);
      });
      hasContentCache.set(index, result);
    }
    return result;
  }

  /** The first section with words or pictures from index `from` on, in direction dir, or null. */
  async function sectionWithWords(
    from: number,
    dir: 1 | -1,
  ): Promise<number | null> {
    const b = book.value;
    if (!b) return null;
    for (let i = from; i >= 0 && i < b.sectionCount; i += dir) {
      if (await hasContent(b, i)) return i;
    }
    return null;
  }

  /** Whether a section has a word the word-by-word mode stops at; found on an inert copy, so that nothing on screen changes. */
  async function hasStop(
    b: Book,
    index: number,
    includeKnown: boolean,
  ): Promise<boolean> {
    const lang = language;
    const copy = document.implementation
      .createHTMLDocument("")
      .createElement("div");
    copy.innerHTML = (await b.section(index)).html;
    let found = false;
    for (const run of wordRuns(copy)) {
      markRun(
        run,
        lang,
        (word) => vocabulary.level(lang, word),
        (span) => {
          if (stopsAt(span, includeKnown)) found = true;
        },
      );
      if (found) return true;
    }
    return false;
  }

  /** The first section from index `from` on, in direction dir, with a word to stop at, or null. */
  async function sectionWithStop(
    from: number,
    dir: 1 | -1,
    includeKnown: boolean,
  ): Promise<number | null> {
    const b = book.value;
    let index = await sectionWithWords(from, dir);
    while (b && index !== null) {
      if (await hasStop(b, index, includeKnown)) return index;
      index = await sectionWithWords(index + dir, dir);
    }
    return null;
  }

  /** Load and show a section; returns whether it was shown (false when stale or when there is no target). */
  async function show(
    target: number | null | Promise<number | null>,
    arrival: Arrival,
  ): Promise<boolean> {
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
      if (section.html.length > LONG_SECTION_CHARS && laidOut()) {
        await drawFrame();
        if (token !== navigation) return false;
      }
      const before = shown ? sectionIndex.value : null;
      shown = { section, arrival };
      sectionIndex.value = index;
      render();
      if (before !== null && Math.abs(index - before) === 1)
        turnChapter(index > before ? 1 : -1);
      readAhead(b, index, token);
      return true;
    } finally {
      if (token === navigation) busy.value = false;
    }
  }

  /**
   * The next or previous chapter turns in from the side it comes from, as a page does (the one motion rule, motion.css 3):
   * the next from the end of the line (the right, or the left in a right-to-left book and in vertical text). Only the
   * text's transform moves: it is not laid out again, and the chapter buttons around it, one of them just pressed, stay
   * under the finger (2.1). A jump from Contents does not turn.
   */
  function turnChapter(by: 1 | -1): void {
    const text = mounted?.view.content;
    if (!text || !canAnimate(text) || !laidOut()) return;
    const endSide = vertical.value || rtl.value ? -1 : 1;
    const shift = motionToken("--turn-shift", "24px");
    text.animate(
      [
        {
          transform: `translateX(calc(${by * endSide} * ${shift}))`,
          opacity: 0.4,
        },
        { transform: "none", opacity: 1 },
      ],
      {
        duration: motionMs("--dur-turn"),
        easing: motionEase("--ease-arrive"),
      },
    );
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
        if (token === navigation && book.value === b)
          void b.section(index + 1).catch(() => {});
      });
  }

  /** What a page's length depends on, besides the book: the reader's screen, text size, line spacing and typeface. */
  function layoutNow(): string {
    if (!mounted) return "";
    const style = getComputedStyle(mounted.view.content);
    return [
      mounted.scroller.clientWidth,
      mounted.scroller.clientHeight,
      style.fontSize,
      style.lineHeight,
      style.fontFamily,
      vertical.value,
    ].join("|");
  }

  /**
   * Keep a measure of charsPerScreen, over so many screens of text: the first at a layout, then a longer one until one
   * is SETTLED_SCREENS long. Measured on each chapter shown, the pages of every chapter in Contents changed with the
   * chapter on screen (R21 graham-9, stefan-7, inspect-3). A settled one is stored, so the pages stay when the app is
   * opened again (R21 hana-1).
   */
  function keepMeasure(perScreen: number, screens: number): void {
    const b = book.value;
    if (!b) return;
    const layout = layoutNow();
    const kept = keptMeasure();
    if (
      kept &&
      kept.book === b &&
      kept.layout === layout &&
      (kept.screens >= SETTLED_SCREENS || screens <= kept.screens)
    )
      return;
    measure = { book: b, layout, perScreen, screens };
    if (screens >= SETTLED_SCREENS)
      writeStored(
        PAGE_MEASURE_KEY,
        JSON.stringify({ book: bookKey(b), layout, perScreen, screens }),
      );
  }

  /** The measure kept for the book and layout on screen: the one stored when this one is for another; else the last. */
  function keptMeasure(): typeof measure {
    const b = book.value;
    if (!b || !mounted) return measure;
    const layout = layoutNow();
    if (measure && measure.book === b && measure.layout === layout)
      return measure;
    try {
      const saved = JSON.parse(readStored(PAGE_MEASURE_KEY) ?? "null") as {
        book?: unknown;
        layout?: unknown;
        perScreen?: unknown;
        screens?: unknown;
      } | null;
      if (
        saved &&
        saved.book === bookKey(b) &&
        saved.layout === layout &&
        typeof saved.perScreen === "number" &&
        saved.perScreen > 0 &&
        typeof saved.screens === "number"
      ) {
        measure = {
          book: b,
          layout,
          perScreen: saved.perScreen,
          screens: saved.screens,
        };
      }
    } catch {
      // Not a measure: one is taken again.
    }
    return measure;
  }

  /** Whether the measure kept is settled for the book and layout on screen: then nothing is measured again. */
  function settled(): boolean {
    const kept = keptMeasure();
    return (
      kept !== null &&
      kept.book === book.value &&
      kept.screens >= SETTLED_SCREENS &&
      kept.layout === layoutNow()
    );
  }

  /**
   * The height the paragraphs not drawn yet between from and to (pixels from the top of the window) would gain, drawn:
   * each counted by its characters at the measure kept (guessed-text.ts), less the height the browser guessed for it.
   */
  function guessedGain(from: number, to: number): number {
    if (!mounted || mounted.view.content.dataset.hlLong === undefined) return 0;
    const perScreen = reader.charsPerScreen();
    const total = markedOffsets()?.total ?? 0;
    const chars = sectionLengths.value?.[sectionIndex.value] ?? 0;
    const screen = mounted.scroller.getBoundingClientRect().height;
    if (!perScreen || total <= 0 || chars <= 0) return 0;
    const guessed = guessedText(mounted.view.content, from, to);
    return (
      ((guessed.chars * chars) / total / perScreen) * screen - guessed.height
    );
  }

  /** The screens each section shown filled, for the book at a layout (see sectionScreens). */
  let screensBySection: {
    book: Book;
    layout: string;
    screens: Map<number, number>;
  } | null = null;

  /** Note the screens the shown section fills, once its words are marked and its parts found. */
  function measureSection(): void {
    const b = book.value;
    if (
      !b ||
      !mounted ||
      !shown ||
      busy.value ||
      marking.value ||
      (vertical.value && !pages)
    )
      return;
    const layout = layoutNow();
    if (
      !screensBySection ||
      screensBySection.book !== b ||
      screensBySection.layout !== layout
    )
      screensBySection = { book: b, layout, screens: new Map() };
    let screens: number;
    if (pages) screens = pages.place().of;
    else {
      // From the top of what scrolls, as screensLeft counts from the screen: on the first, one screen fewer.
      const { scroller } = mounted;
      const box = scroller.getBoundingClientRect();
      const content = mounted.view.content.getBoundingClientRect();
      if (box.height <= 0) return;
      screens =
        (content.bottom -
          (box.top - scroller.scrollTop) +
          guessedGain(content.top, content.bottom)) /
        box.height;
    }
    screensBySection.screens.set(sectionIndex.value, screens);
  }

  /** Whether a long section may leave its far paragraphs unlaid (content-visibility, book-words.css; see late-layout.ts). */
  function laysOutLate(): boolean {
    return (
      typeof CSS !== "undefined" &&
      typeof CSS.supports === "function" &&
      CSS.supports("content-visibility", "auto")
    );
  }

  /**
   * Before the page is taken to node (to the section's end with none), the paragraphs above it are laid out: see
   * late-layout.ts. Chrome's scroll anchoring missed too, once in twelve steps back up from a reopened place (115 px).
   */
  function layOutBefore(node: Node | null): void {
    if (!mounted || mounted.view.content.dataset.hlLong === undefined) return;
    layOutUpTo(mounted.view.content, node);
  }

  /**
   * Once a scroll rests, lay out the paragraphs above the screen that were passed too fast to be drawn, keeping the
   * first word on screen where it is (late-layout.ts): scrolling back up then never meets a paragraph that grows.
   */
  function layOutPassed(): void {
    if (
      !mounted ||
      vertical.value ||
      mounted.view.content.dataset.hlLong === undefined
    )
      return;
    const word = firstVisibleWord(words.spans);
    if (!word) return;
    const before = word.getBoundingClientRect().top;
    if (!layOutUpTo(mounted.view.content, word)) return;
    const moved = word.getBoundingClientRect().top - before;
    if (Math.abs(moved) >= 1)
      axis().setOffset(
        mounted.scroller,
        axis().offset(mounted.scroller) + moved,
      );
  }

  /** Lay the host out top to bottom when the setting is on and the open book asks for it; the scroller then scrolls sideways. */
  function applyLayout(): void {
    vertical.value = verticalText && book.value?.vertical === true;
    if (!mounted) return;
    const { scroller, host } = mounted;
    // writing-mode on the scroller makes it scroll sideways from the right edge; the host and the shadow root inherit it.
    scroller.style.writingMode = vertical.value ? "vertical-rl" : "";
    // The scroller's margins in vertical text are in style.css (.epub-scroller[data-writing]): 32 px from the screen's
    // edges on a phone, a block of columns in the middle of the window on a computer (story V5).
    for (const element of [scroller, host]) {
      if (vertical.value) element.dataset.writing = "vertical-rl";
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
      onPage: () => updateProgress(),
      // Wider than a phone, two pages side by side (story VR11).
      spread: () =>
        !(typeof matchMedia === "function" && matchMedia(PAGED_SCREEN).matches),
    });
  }

  const axis = () => scrollAxis(vertical.value);

  /** Whether the page is laid out (it is not while hidden, nor in jsdom). */
  function laidOut(): boolean {
    if (!mounted) return false;
    const box = mounted.scroller.getBoundingClientRect();
    return box.width > 0 || box.height > 0;
  }

  /**
   * Show the section: its text first, unmarked (a word's mark takes no room, so marking moves
   * nothing), at its place; then its words are marked (see markWords).
   */
  function render(): void {
    stopMarking();
    if (mounted && shown) {
      const { view } = mounted;
      applyLayout();
      // The book's language, so that a screen reader picks its voice and the browser its fonts and hyphenation. Set
      // before the section goes in: set after, it made the browser work out the long section's styles a second time.
      view.content.lang = language;
      setDefaultDirection(view.content, language);
      if (shown.section.html.length > LONG_SECTION_CHARS && laysOutLate())
        view.content.dataset.hlLong = "";
      else delete view.content.dataset.hlLong;
      // A long section opened at its top shows its first screens first; elsewhere its place needs the whole layout.
      const holds =
        shown.arrival === "top" &&
        shown.section.html.length > LONG_SECTION_CHARS &&
        laidOut();
      view.show(shown.section, holds ? FIRST_SHOWN_CHARS : undefined);
      // Set before the marking starts, which counts the words once every block is back (see markWords).
      puttingBack = holds ? putBackHeld(navigation) : Promise.resolve();
      // A section marked at once is marked before its place is set: words wrapped after it would make the
      // browser's scroll anchoring move the page, and show its scrollbar, which then takes taps at the edge.
      const atOnce = marksAtOnce();
      if (atOnce) markWords();
      const first = view.content.firstElementChild;
      rtl.value = first !== null && getComputedStyle(first).direction === "rtl";
      // Before the position is set: the rows take their room at once (see hideBanners), so the text does not shift afterwards.
      void showBanners();
      releasePlace?.();
      scrollTo(shown.arrival);
      if (!atOnce) markWords();
      // Once the words on screen are marked (a long section marks them first), the first of them is kept in place.
      const arrival = shown.arrival;
      if (
        arrival === "bottom" ||
        (typeof arrival === "object" && "fraction" in arrival) ||
        keptBelowTheTop(arrival)
      ) {
        holdPlace(
          typeof arrival === "object" && "fraction" in arrival
            ? arrival.textOffset
            : undefined,
        );
      }
      // The new section's pages, from where it was opened.
      pages?.measure();
    }
    updateProgress();
  }

  /** Put the held blocks back into the layout a slice a frame, once the first screens are drawn. */
  async function putBackHeld(token: number): Promise<void> {
    let more = true;
    while (more) {
      await drawFrame();
      if (token !== navigation || !mounted) return;
      // Where far paragraphs are laid out late (laysOutLate), the rest costs little to lay out: all of it at once.
      more = mounted.view.putBack(laysOutLate() ? Infinity : PUT_BACK_CHARS);
    }
  }

  /** What markableUnasked needs to know about the shown section. */
  function unaskedContext() {
    const lower = new Map<string, boolean>();
    const inside = new Map<string, boolean>();
    return {
      language,
      ordinary: ordinaryWord,
      capitalInsideSentence(word: string) {
        let seen = inside.get(word);
        if (seen === undefined) {
          seen = (spansByWord.get(word) ?? []).some(
            (span) =>
              /^\p{Lu}/u.test(span.textContent ?? "") && insideSentence(span),
          );
          inside.set(word, seen);
        }
        return seen;
      },
      seenInLowerCase(word: string) {
        let seen = lower.get(word);
        if (seen === undefined) {
          seen = (spansByWord.get(word) ?? []).some(
            (span) => !/^\p{Lu}/u.test(span.textContent ?? ""),
          );
          lower.set(word, seen);
        }
        return seen;
      },
    };
  }

  /**
   * The different words of the part on screen still at unknown, and those at the reader's own levels,
   * once the marking has ended; read a slice at a time. Null when another section was shown meanwhile.
   */
  async function partWordsByLevel(
    atEnd: boolean | number = false,
  ): Promise<{
    unknown: Set<string>;
    kept: Set<string>;
    spelled: Set<string>;
  } | null> {
    if (!mounted) return null;
    const token = navigation;
    const stale = () => !mounted || token !== navigation;
    // Counted from the saved words themselves, once they are read: the spans' levels are painted from them and can lag
    // behind (a book shown before the saved words were read showed every word as unknown; R20 finding L6).
    await vocabulary.load?.(language);
    await whenMarked();
    if (stale()) return null;
    updatePart();
    const spans = partSpans(
      typeof atEnd === "number"
        ? atEnd
        : atEnd
          ? Math.max(0, words.parts.length - 1)
          : partIndex,
    );
    const unknown = new Set<string>();
    const kept = new Set<string>();
    const spelled = new Set<string>();
    const context = unaskedContext();
    const collect = (i: number) => {
      for (const span of spans.slice(
        i * COLLECT_STEP,
        (i + 1) * COLLECT_STEP,
      )) {
        const word = span.dataset.word;
        if (!word || !markableUnasked(span, context)) continue;
        // Only words never given a level: one at any of the reader's levels stays, even one shown as unknown.
        // Counted by the word a level belongs to (niños and niño are one), so that the count asked is the count marked.
        const key = vocabulary.levelWord(language, word);
        const level = vocabulary.level(language, word) || UNKNOWN;
        if (level === UNKNOWN) {
          unknown.add(key);
          spelled.add(word);
        } else if (level !== KNOWN) kept.add(key);
      }
    };
    const steps = Math.ceil(spans.length / COLLECT_STEP);
    if (steps <= 1) collect(0);
    else if (!(await runSliced(steps, collect, slices).done) || stale())
      return null;
    return { unknown, kept, spelled };
  }

  /** Drop the marking and the repaint in progress, and what was found from the spans. */
  function stopMarking(): void {
    markJob?.cancel();
    markJob = null;
    paintJob?.cancel();
    paintJob = null;
    spansByWord = new Map();
    words = { spans: [], parts: [] };
    partIndex = -1;
    batch(() => {
      marking.value = false;
      markProgress.value = 1;
    });
  }

  /**
   * Wrap the shown section's words in spans. The blocks of text on screen, and a screen's
   * worth before and after them, are marked at once, before the browser draws the section;
   * the others in slices after it, those after the screen first. A page that is not laid out,
   * and a section of ordinary length, is marked at once. The words and parts are found (divide) when all are marked.
   */
  function markWords(): void {
    if (!mounted) return;
    const runs = wordRuns(mounted.view.content);
    const lang = language;
    const levelOf = (word: string) => vocabulary.level(lang, word);
    const index = spansByWord;
    const remember = (span: HTMLElement, word = span.dataset.word ?? "") => {
      const list = index.get(word);
      if (list) list.push(span);
      else index.set(word, [span]);
    };
    // Each block's saved phrases are drawn as soon as its words are marked, with the patterns of the moment.
    const mark = (run: TextRun) => {
      const patterns = chunks?.patterns(lang) ?? null;
      if (!patterns) {
        markRun(run, lang, levelOf, remember);
        return;
      }
      const made: HTMLElement[] = [];
      markRun(run, lang, levelOf, (span) => {
        remember(span);
        made.push(span);
      });
      chunkBlock(made, patterns);
    };
    const [from, near] = runsOnScreen(runs);
    // Runs in held blocks have no place on the page yet: they are marked with the rest.
    const to = Math.min(near, firstHeld(runs));
    for (let i = from; i < to; i++) mark(runs[i]!);
    const rest = [...runs.slice(to), ...runs.slice(0, from)];
    if (rest.length === 0) {
      marked();
      return;
    }
    const total = runs.length;
    // Until every word is found there are no counts, and the label is the section's when it is one part.
    const parts = sectionParts(
      mounted.view.content,
      [],
      book.value ? entriesIn(book.value.toc, sectionIndex.value) : [],
    );
    batch(() => {
      marking.value = true;
      markProgress.value = (to - from) / total;
      counts.value = noCounts(untracked(levels));
      partLabel.value = parts.length === 1 ? (parts[0]?.label ?? null) : null;
      partFragment.value = undefined;
    });
    const job = runSliced(rest.length, (i) => mark(rest[i]!), {
      ...slices,
      onProgress: (done) => {
        if (markJob === job) markProgress.value = (to - from + done) / total;
      },
    });
    markJob = job;
    void job.done.then(async (completed) => {
      // Counted once the whole section is laid out: the pages left are measured on it.
      await puttingBack;
      if (markJob !== job) return;
      markJob = null;
      if (completed) marked();
    });
  }

  /** Every word of the shown section is marked: find its words and parts, and count them. */
  function marked(): void {
    batch(() => {
      marking.value = false;
      markProgress.value = 1;
      divide();
    });
  }

  /** Finish the marking and the repaint now, in one piece, for a caller that needs every word. */
  function settle(): void {
    const job = markJob;
    if (job) {
      while (mounted?.view.putBack(Infinity));
      markJob = null;
      job.finish();
      marked();
    }
    const paint = paintJob;
    if (paint) {
      paintJob = null;
      paint.finish();
      countWords();
    }
  }

  /** The index of the first run inside a held block (they all come after the shown ones), or runs.length. */
  function firstHeld(runs: TextRun[]): number {
    const view = mounted?.view;
    if (!view?.holds(runs[runs.length - 1]?.nodes[0])) return runs.length;
    let low = 0;
    let high = runs.length;
    while (low < high) {
      const middle = (low + high) >> 1;
      if (view.holds(runs[middle]!.nodes[0])) high = middle;
      else low = middle + 1;
    }
    return low;
  }

  /** A section of ordinary length, or one on a page not laid out, is marked at once: finding what is on screen would cost a layout of its own. */
  function marksAtOnce(): boolean {
    return (
      !laidOut() || (shown?.section.html.length ?? 0) <= LONG_SECTION_CHARS
    );
  }

  /** The runs to mark before the section is drawn, as a range [from, to): those on screen and a screen's worth either side. */
  function runsOnScreen(runs: TextRun[]): [number, number] {
    if (!mounted || marksAtOnce()) return [0, runs.length];
    return runsNearScreen(
      {
        scroller: mounted.scroller,
        content: mounted.view.content,
        vertical: vertical.value,
      },
      runs,
    );
  }

  /**
   * Paint new levels on the spans of the changed words; a change to many spans is painted in slices, then counted.
   * Each word is painted with the level it shows now (a printed form shows its dictionary form's).
   */
  function repaint(changed: string[], draw = false): void {
    if (!mounted) return;
    // The writes of an earlier change come first, so that a later change to the same word wins.
    if (paintJob) {
      const earlier = paintJob;
      paintJob = null;
      earlier.finish();
    }
    const lang = language;
    // Only words with spans on the page: a change names every form of a word a table knows (a verb has a hundred), most not printed here.
    const levelsByWord = new Map(
      changed
        .filter((word) => spansByWord.has(word))
        .map((word) => [word, String(vocabulary.level(lang, word))]),
    );
    const targets: HTMLElement[] = [];
    const add = (span: HTMLElement) => {
      const level = levelsByWord.get(span.dataset.word ?? "");
      if (level !== undefined && span.dataset.level !== level)
        targets.push(span);
    };
    // Spans still to be made while words are being marked get their level when they are made.
    for (const word of levelsByWord.keys()) spansByWord.get(word)?.forEach(add);
    const paint = (span: HTMLElement) => {
      const level = levelsByWord.get(span.dataset.word ?? "");
      if (level !== undefined) span.dataset.level = level;
    };
    if (targets.length <= PAINT_AT_ONCE) {
      targets.forEach(paint);
      // A level the reader set on a few words draws itself on each of them, as a highlighter would (R21 design A).
      if (draw && targets.length <= DRAW_AT_MOST) drawMarks(targets);
      countWords();
      return;
    }
    const job = runSliced(
      Math.ceil(targets.length / PAINT_STEP),
      (i) => targets.slice(i * PAINT_STEP, (i + 1) * PAINT_STEP).forEach(paint),
      {
        budgetMs: 0,
        yieldTo: slices?.yieldTo ?? frameStep,
        now: slices?.now,
      },
    );
    paintJob = job;
    void job.done.then((completed) => {
      if (paintJob !== job) return;
      paintJob = null;
      if (completed) countWords();
    });
  }

  /**
   * Draw the saved phrases of the shown section anew (they or the dictionary
   * forms changed): every chunk is taken away, and the words marked so far are
   * matched again, block by block; words still to be marked are matched when
   * they are. Nothing is touched when there were no chunks and are no phrases.
   */
  function rechunk(): void {
    if (!mounted || !chunks) return;
    const { content } = mounted.view;
    const patterns = chunks.patterns(language);
    const had = content.querySelector(DRAWN_SELECTOR) !== null;
    if (!patterns && !had) return;
    if (had) unwrapChunks(content);
    if (!patterns) return;
    let block: Element | null = null;
    let pieces: HTMLElement[] = [];
    for (const span of content.querySelectorAll<HTMLElement>(".hl-word")) {
      const own = blockOf(span, content);
      if (own !== block) {
        if (pieces.length > 1) chunkBlock(pieces, patterns);
        block = own;
        pieces = [];
      }
      pieces.push(span);
    }
    if (pieces.length > 1) chunkBlock(pieces, patterns);
  }

  /** Resolves when the shown section is marked and painted. */
  async function whenMarked(): Promise<void> {
    for (let job = markJob ?? paintJob; job; job = markJob ?? paintJob) {
      await job.done;
      // A finished marking job is dropped once the held blocks are back (see markWords).
      await puttingBack;
    }
  }

  function updateProgress(): void {
    const count = book.value?.sectionCount ?? 0;
    if (count === 0 || !sectionLengths.value) {
      progress.value = null;
      return;
    }
    const fraction = scrollFraction();
    progress.value =
      textProgress(sectionLengths.value, sectionIndex.value, fraction) ??
      Math.min(1, (sectionIndex.value + fraction) / count);
  }

  /** Take the open book's section lengths from the store, or measure them in the background and keep them. */
  function measureText(b: Book): void {
    const saved = textLengths?.load(b);
    if (saved) {
      sectionLengths.value = saved;
      updateProgress();
      return;
    }
    const controller = new AbortController();
    measuring = controller;
    void measureSections(b, controller.signal).then((lengths) => {
      if (measuring === controller) measuring = null;
      if (!lengths || book.value !== b) return;
      sectionLengths.value = lengths;
      textLengths?.save(b, lengths);
      updateProgress();
    });
  }

  /** Find the shown section's words and parts, then the part on screen. */
  function divide(): void {
    const spans = mounted ? wordSpans(mounted.view.content) : [];
    const entries =
      mounted && book.value
        ? entriesIn(book.value.toc, sectionIndex.value)
        : [];
    words = {
      spans,
      parts: mounted ? sectionParts(mounted.view.content, spans, entries) : [],
    };
    partIndex = -1;
    updatePart();
  }

  /**
   * The word spans of the shown section, in reading order. Once it is marked they are the list found then (finding
   * them again reads every word of a long chapter: a tenth of a second on a phone, each time the reading is noted).
   */
  function shownSpans(): HTMLElement[] {
    if (!mounted) return [];
    const { spans } = words;
    const found =
      !markJob &&
      spans.length > 0 &&
      spans[0]!.isConnected &&
      spans[spans.length - 1]!.isConnected;
    return found ? spans : wordSpans(mounted.view.content);
  }

  /** The text offsets of the marked words, worked out once for each list of them (see offsetOf). */
  let offsetIndex: { spans: HTMLElement[]; index: TextOffsets } | null = null;
  function markedOffsets(): TextOffsets | null {
    if (!mounted || shownSpans() !== words.spans || words.spans.length === 0)
      return null;
    if (offsetIndex?.spans !== words.spans)
      offsetIndex = {
        spans: words.spans,
        index: textOffsets(mounted.view.content, words.spans),
      };
    return offsetIndex.index;
  }

  /**
   * How many characters of the shown section's text come before a word: from the marked words' index when the section
   * is marked, read from the text otherwise. Asked at scroll frames, so not read from the whole text each time.
   */
  function offsetOf(span: Node): number {
    return (
      markedOffsets()?.of(span) ?? textOffsetOf(mounted!.view.content, span)
    );
  }

  /** The words of a part; all of the section's when it has no such part. */
  function partSpans(index: number): HTMLElement[] {
    const part = words.parts[index];
    return part ? words.spans.slice(part.from, part.to) : words.spans;
  }

  function partOf(span: HTMLElement | null): number {
    return span && words.parts.length > 1
      ? partAt(words.parts, words.spans.indexOf(span))
      : 0;
  }

  /** The part that holds the first word on screen. With no word on screen (a full-page picture) the part stays, or is the last one when every word is above the screen. */
  function partOnScreen(): number {
    if (words.parts.length <= 1) return 0;
    const first = firstVisibleWord(words.spans);
    if (first) return partOf(first);
    return words.spans.length > 0
      ? words.parts.length - 1
      : Math.max(0, partIndex);
  }

  /** Follow the first word on screen into its part; relabel and recount only when the part changed. */
  function updatePart(): void {
    const index = partOnScreen();
    if (index === partIndex) return;
    partIndex = index;
    partLabel.value = words.parts[index]?.label ?? null;
    partFragment.value =
      words.parts.length > 1 ? words.parts[index]?.fragment : undefined;
    countWords();
  }

  /** The first (dir 1) or last (dir -1) word to stop at in the first part from index `first` on, in direction dir, that has one. */
  function stopFrom(
    first: number,
    dir: 1 | -1,
    includeKnown: boolean,
  ): { span: HTMLElement; label: string | null } | null {
    for (
      let i = first;
      i >= 0 && i < Math.max(1, words.parts.length);
      i += dir
    ) {
      const spans = partSpans(i);
      const span = (dir === 1 ? spans : [...spans].reverse()).find((s) =>
        stopsAt(s, includeKnown),
      );
      if (span) return { span, label: words.parts[i]?.label ?? null };
    }
    return null;
  }

  /** The spans of the part that holds `from`, or null when `from` is not a word of the shown section. */
  function partAround(
    from: HTMLElement,
  ): { spans: HTMLElement[]; at: number; part: number } | null {
    const at = words.spans.indexOf(from);
    if (at < 0) return null;
    const part = words.parts.length > 1 ? partAt(words.parts, at) : 0;
    const range = words.parts.length > 1 ? words.parts[part] : undefined;
    const first = range?.from ?? 0;
    return {
      spans: words.spans.slice(first, range?.to ?? words.spans.length),
      at: at - first,
      part,
    };
  }

  function countWords(): void {
    const config = untracked(levels);
    const next: Partial<Record<Level, number>> = { ...noCounts(config) };
    if (mounted) {
      // Each word once, however often and in whatever form it appears: marking one word moves a count by one (fix
      // story S10), and the forms of a dictionary word count as that word, as the vocabulary panel's rows do (round finding).
      // Run after every mark over every span of the part: the key of each printed word is worked out once, and a span
      // whose word is counted already is passed over before anything else is read from it.
      const counted = new Set<string>();
      const keys = new Map<string, string>();
      for (const span of partSpans(partIndex)) {
        const word = span.dataset.word;
        if (!word) continue;
        let key = keys.get(word);
        if (key === undefined) {
          key = vocabulary.levelWord(language, word);
          keys.set(word, key);
        }
        if (counted.has(key) || !isVocabularySpan(span)) continue;
        counted.add(key);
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
    if (arrival === "top") a.setOffset(scroller, 0);
    else if (arrival === "bottom") {
      layOutBefore(null);
      a.setOffset(scroller, a.range(scroller));
    } else if ("keep" in arrival) {
      layOutBefore(null);
      keepOnScreen(arrival);
    } else if ("fraction" in arrival) {
      layOutBefore(
        arrival.textOffset === undefined
          ? null
          : (textPointAt(view.content, arrival.textOffset)?.node ?? null),
      );
      a.setOffset(scroller, arrival.fraction * a.range(scroller));
      if (arrival.textOffset !== undefined) scrollToText(arrival.textOffset);
    } else {
      const target = view.content.querySelector(
        `#${CSS.escape(arrival.fragment)}`,
      );
      // 'start' is the start of the block direction: the top, or the right edge in vertical text.
      if (target) scrollToStartOf(target);
      else a.setOffset(scroller, 0);
    }
  }

  /**
   * Bring an element of the section to the start of the screen ('start' of the block direction: the top, or the
   * right edge in vertical text) by scrolling the page alone. scrollIntoView also scrolls every box around the
   * page that can scroll, the document among them: on a phone that pushed the book's name off the top of the
   * screen after a jump from Contents. Those are put back.
   */
  function scrollToStartOf(element: Element): void {
    if (!element.scrollIntoView || !mounted) return;
    layOutBefore(element);
    const around: { box: Element; top: number; left: number }[] = [];
    for (let box = mounted.scroller.parentElement; box; box = box.parentElement)
      around.push({ box, top: box.scrollTop, left: box.scrollLeft });
    const page = mounted.scroller.ownerDocument.scrollingElement;
    if (page && !around.some((a) => a.box === page))
      around.push({ box: page, top: page.scrollTop, left: page.scrollLeft });
    element.scrollIntoView({ block: "start" });
    for (const { box, top, left } of around) {
      if (box.scrollTop !== top) box.scrollTop = top;
      if (box.scrollLeft !== left) box.scrollLeft = left;
    }
  }

  /** Where a button is along the scroll axis: its line, as linePosition has it. */
  function lineOfButton(button: HTMLElement): number {
    return linePosition(button.getBoundingClientRect(), vertical.value).line;
  }

  /**
   * Scroll so that the pressed button is where it was on screen. The row it is in comes at the same
   * place in every section (the top row above the text, the bottom row at the end or at the screen's
   * bottom edge, see book-theme.css), so this is the start or the end of the section when the button
   * was pressed there. A button's line falls by as much as the offset grows (see linePosition).
   */
  function keepOnScreen({
    keep,
    line,
  }: {
    keep: HTMLElement;
    line: number;
  }): void {
    if (!mounted) return;
    const { scroller } = mounted;
    const a = axis();
    a.setOffset(scroller, 0);
    a.setOffset(
      scroller,
      Math.min(a.range(scroller), Math.max(0, lineOfButton(keep) - line)),
    );
  }

  /** Whether the place is a kept button scrolled into the section: that place is held while the page settles, as the end is. */
  function keptBelowTheTop(arrival: Arrival): boolean {
    return (
      typeof arrival === "object" &&
      "keep" in arrival &&
      !!mounted &&
      axis().offset(mounted.scroller) > 0
    );
  }

  /**
   * Show Previous / Next above the text when a section with words lies in their direction, and
   * "Go on to …" below it when one lies ahead (at the book's end the row goes: the end of the
   * book is said in its place).
   */
  async function showBanners(): Promise<void> {
    if (!mounted) return;
    const { start, end, startNext } = mounted;
    hideBanners();
    // At once, unlike the buttons: it does not wait for the sections around, and the place is set after it.
    const index = sectionIndex.value;
    mounted.endOffer?.show(index);
    mounted.startNote?.show(index);
    placeStartNote();
    placePartEnds(index);
    const b = book.value;
    const noun = sectionNoun(b);
    // In vertical text and in right-to-left text the start banner is at the right end and the end banner at the left.
    const backward = vertical.value || rtl.value;
    for (const row of [start.parentElement, end.parentElement])
      row?.setAttribute("dir", rtl.value ? "rtl" : "ltr");
    start.textContent = backward ? `Previous ${noun} →` : `← Previous ${noun}`;
    startNext.textContent = backward ? `← Next ${noun}` : `Next ${noun} →`;
    end.textContent = goOnLabel(b, null, noun, backward);
    const [previous, next] = await Promise.all([
      sectionWithWords(index - 1, -1),
      sectionWithWords(index + 1, 1),
    ]);
    if (
      mounted?.start !== start ||
      book.value !== b ||
      sectionIndex.value !== index
    )
      return;
    end.textContent = goOnLabel(b, next, noun, backward);
    start.hidden = previous === null;
    end.hidden = startNext.hidden = next === null;
    if (start.parentElement)
      start.parentElement.hidden = previous === null && next === null;
    if (end.parentElement) end.parentElement.hidden = next === null;
  }

  /** The part-end boxes in the shown section's text. */
  let partEnds: HTMLElement[] = [];
  /** The box above the first paragraph (showLead), while it is there. */
  let lead: { host: HTMLElement; remove: () => void } | null = null;
  function clearLead(): void {
    lead?.remove();
  }

  /** Take the part-end boxes out of the text (chapter-marks.ts). */
  function clearPartEnds(): void {
    clearPartEndBoxes(partEnds, mounted?.endOffer);
    partEnds = [];
  }

  function placeStartNote(): void {
    const row = mounted?.startNote?.row;
    if (mounted && row) placeStartNoteIn(mounted.view.content, row);
  }

  function placePartEnds(index: number): void {
    clearPartEnds();
    const offer = mounted?.endOffer;
    const b = book.value;
    if (mounted && offer && b)
      partEnds = placePartEndsIn(
        mounted.view.content,
        offer,
        b,
        index,
        mounted.host.dataset.writing,
      );
  }

  /**
   * Hide the three buttons. While a section loads their rows keep their room (a hidden button is
   * only invisible, see book-theme.css), so the text does not shift under a restored position
   * when the buttons appear; with no book open the rows go too.
   */
  function hideBanners(rows = false): void {
    if (!mounted) return;
    const { start, end, startNext } = mounted;
    for (const button of [start, end, startNext]) {
      button.hidden = true;
      button.removeAttribute("aria-busy");
      if (button.parentElement) button.parentElement.hidden = rows;
    }
    mounted.endOffer?.show(null);
    mounted.startNote?.show(null);
    clearPartEnds();
    // The block above the first paragraph stays while its section does (the words marked again, a word list loaded:
    // Bjørn's block before page one went when the analyser arrived); another section, or the book closed, takes it.
    if (rows || !lead?.host.isConnected) clearLead();
  }

  /** Whether any part of the span is inside the scroller's box. */
  function onScreen(span: HTMLElement): boolean {
    return mounted !== null && isOnScreen(mounted.scroller, span);
  }

  /**
   * The first word on screen, or null when there is none (screen-words.ts). Among the marked words once the section is
   * marked: finding the words again reads every word of the chapter, which the place saved at each scroll did.
   */
  function firstVisibleWord(spans = shownSpans()): HTMLElement | null {
    if (!mounted) return null;
    return firstWordOnScreen(
      {
        scroller: mounted.scroller,
        content: mounted.view.content,
        vertical: vertical.value,
        busy: busy.value,
      },
      spans,
    );
  }

  /**
   * Put the start of the line that holds the character at offset at the
   * start of the screen (its top, or its right edge in vertical text). Does
   * nothing when the section's text is shorter or not laid out.
   */
  function scrollToText(offset: number): void {
    if (!mounted) return;
    const { scroller, view } = mounted;
    layOutBefore(textPointAt(view.content, offset)?.node ?? null);
    const box = textBoxAt(view.content, offset);
    if (!box) return;
    const screen = scroller.getBoundingClientRect();
    const a = axis();
    a.setOffset(
      scroller,
      a.offset(scroller) +
        (vertical.value ? screen.right - box.right : box.top - screen.top),
    );
  }

  /** Whether the page is scrolled to the end of the section, with the row of chapter buttons on screen. */
  function atSectionEnd(): boolean {
    return (
      mounted !== null &&
      axis().range(mounted.scroller) - axis().offset(mounted.scroller) < 1
    );
  }

  /** Whether the page is scrolled to the start of the section, with the row of chapter buttons above the text on screen. */
  function atSectionStart(): boolean {
    return mounted !== null && axis().offset(mounted.scroller) < 1;
  }

  /**
   * The first word on screen as the number of characters of the section's text before it, or undefined when
   * there is none. At the start or the end of the section, the place is kept as that edge (its scroll fraction,
   * 0 or 1) and not as a word: a word put at the top would hide the row above the text.
   */
  function firstWordOffset(): number | undefined {
    if (atSectionStart() || atSectionEnd()) return undefined;
    const word = mounted ? firstVisibleWord() : null;
    return word && mounted ? offsetOf(word) : undefined;
  }

  function scrollFraction(): number {
    if (!mounted)
      return shown &&
        typeof shown.arrival === "object" &&
        "fraction" in shown.arrival
        ? shown.arrival.fraction
        : 0;
    const a = axis();
    const range = a.range(mounted.scroller);
    return range > 0 ? Math.min(1, a.offset(mounted.scroller) / range) : 0;
  }

  async function setLevel(span: HTMLElement, level: Level): Promise<void> {
    const word = span.dataset.word;
    if (!word) return;
    // An Arabic word is saved without its vowel marks: the word list shows it as first met (src/vocab/shown-forms.ts).
    if (level !== 0 && span.textContent)
      rememberShownForm(language, word, span.textContent);
    // A German noun is saved in lower case and shown with its capital, as printed inside a sentence (R21, daniel-4).
    if (
      level !== 0 &&
      span.textContent &&
      capitalisesNouns(language) &&
      !opensSentence(textBefore(span))
    )
      rememberNounCapital(language, word, span.textContent);
    await vocabulary.set(language, [{ word, level }]);
  }

  function followLink(href: string): void {
    const b = book.value;
    if (!b) return;
    const location = b.resolve(href, sectionIndex.value);
    if (location) void reader.goTo(location);
    else if (/^https?:/i.test(href)) window.open(href, "_blank", "noopener");
  }

  /** onClick is given where the button was on screen when pressed (see keepOnScreen). */
  function banner(
    doc: Document,
    className: string,
    onClick: (pressed: { keep: HTMLElement; line: number }) => void,
  ): HTMLElement {
    // The app's words, in its direction and language (appText); the row they sit in runs the way the book's pages go.
    const button = appText(doc.createElement("button"));
    button.type = "button";
    button.classList.add("hl-banner", className);
    button.hidden = true;
    // Out of the Tab order: Shift+Tab from the text would jump to the chapter's end. Paging and the arrows reach the next chapter.
    button.tabIndex = -1;
    button.addEventListener("click", () => {
      // Shown as pressed until the section it leads to is shown (showBanners hides it then).
      button.setAttribute("aria-busy", "true");
      onClick({ keep: button, line: lineOfButton(button) });
    });
    return button;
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
    releasePlace?.();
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
  function step(
    dir: 1 | -1,
    arrival: Arrival = dir === 1 ? "top" : "bottom",
  ): Promise<void> {
    if (stepping) return stepping;
    const loading = show(
      sectionWithWords(sectionIndex.value + dir, dir),
      arrival,
    ).then(() => {});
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
      const doc = host.ownerDocument;
      // A pressed button stays under the finger, so that it can be pressed again (see keepOnScreen); except
      // "Go on to …" under the text, which opens the next chapter at its start, to be read from there.
      const start = banner(
        doc,
        "hl-start-banner",
        (pressed) => void step(-1, pressed),
      );
      const end = banner(
        doc,
        "hl-end-banner",
        () => void readOn(() => reader.nextSection()),
      );
      // Previous and Next above the text, in a row; "Go on to …" alone below it, the chapter's end above it.
      // Next goes to the next contents entry: the next part of this section when it has one, else the next section.
      const startNext = banner(doc, "hl-start-next", (pressed) => {
        // Within the section no new section is shown to end the pressed look: it ends here.
        if (stepPart(1)) pressed.keep.removeAttribute("aria-busy");
        else void step(1, pressed);
      });
      const row = (
        className: string,
        ...buttons: HTMLElement[]
      ): HTMLElement => {
        const div = doc.createElement("div");
        div.className = `hl-banner-row ${className}`;
        div.hidden = true;
        div.append(...buttons);
        return div;
      };
      // The rows' places are kept (book-theme.css): the bottom one at the screen's bottom edge under a short section.
      host.dataset.chapterRows = "";
      view.content.before(row("hl-banner-row-start", start, startNext));
      const endRow = row("hl-banner-row-end", end);
      view.content.after(endRow);
      const endOffer = chapterEnd?.(doc) ?? null;
      if (endOffer) endRow.before(endOffer.row);
      const startNote = chapterStart?.(doc) ?? null;
      mounted = {
        scroller,
        host,
        view,
        start,
        end,
        startNext,
        endOffer,
        startNote,
      };

      const stopPreview = clickMovesOn
        ? previewNextLevel(view.content, clickMovesOn, (span) => {
            const now = Number(span.dataset.level) || 0;
            return nextLevelOption
              ? nextLevelOption(now)
              : nextLevel(levels(), now);
          })
        : () => {};
      const stopGestures = listenForWordGestures(
        view.content,
        {
          onTap: (span, finger) => {
            if (onTapWord?.(span, finger)) return;
            // A name or a grammar word has no status to change; a long press still defines it.
            if (!isVocabularySpan(span)) return;
            lastTapped = span;
            void reader.cycle(span);
          },
          onDefine,
          ...(onSelect && { onSelect }),
          ...(onSelectCancel && { onSelectCancel }),
          ...(onExtend && { onExtend }),
          ...(onTapNear && { onTapNear }),
          ...(onRingStart && {
            onRingStart: (span: HTMLElement, x: number, y: number) =>
              isVocabularySpan(span) && onRingStart(span, x, y),
          }),
          ...(onRingMove && { onRingMove }),
          ...(onRingEnd && { onRingEnd }),
          // The edge the text runs towards pages forward.
          onEdgeTap: (edge) =>
            void (edge === forwardEdge(rtl.value, vertical.value)
              ? reader.pageForward()
              : reader.pageBack()),
          onLink: followLink,
        },
        () => scroller.getBoundingClientRect(),
        gestureScheme,
      );
      // A phone turned on its side, or a window made wider, shows two pages side by side; narrower, one (VR7, VR11).
      const pagedScreen =
        typeof matchMedia === "function" ? matchMedia(PAGED_SCREEN) : null;
      const onScreenChange = () => pages?.measure();
      pagedScreen?.addEventListener?.("change", onScreenChange);
      // A section shown while the reading screen was hidden gets its pages once the screen shows.
      const shownAgain =
        typeof ResizeObserver === "undefined"
          ? null
          : new ResizeObserver(() => {
              if (pages || !vertical.value) return;
              applyPages();
              (pages as VerticalPages | null)?.measure();
            });
      shownAgain?.observe(scroller);
      const stopPagedScreen = () => {
        pagedScreen?.removeEventListener?.("change", onScreenChange);
        shownAgain?.disconnect();
      };
      const stopWatching = watchScroller(scroller, {
        vertical: () => vertical.value,
        firstWord: () => firstVisibleWord(words.spans),
        ...(inFocus && { inFocus }),
        onScrolled: () => {
          updateProgress();
          updatePart();
        },
        onRested: layOutPassed,
      });
      const unsubscribe = vocabulary.subscribe((change) => {
        if (change.language !== language || !mounted) return;
        repaint(
          change.all
            ? [...spansByWord.keys()]
            : [
                ...change.entries.map((entry) => entry.word),
                ...(change.forms ?? []),
              ],
          !change.all && !change.moved && !change.merged,
        );
      });
      const stopChunks = chunks?.subscribe((changed) => {
        if (changed === language) rechunk();
      });
      render();

      return () => {
        if (shown)
          shown.arrival = {
            fraction: scrollFraction(),
            textOffset: firstWordOffset(),
          };
        stopWatching();
        pages?.stop();
        pages = null;
        stopPagedScreen();
        scroller.style.writingMode = "";
        delete scroller.dataset.writing;
        delete host.dataset.writing;
        delete host.dataset.chapterRows;
        stopGestures();
        stopPreview();
        unsubscribe();
        stopChunks?.();
        releasePlace?.();
        stopMarking();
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
        // Loading already: the scroll position is not this book's yet.
        busy.value = true;
      });
      language = newLanguage;
      hasContentCache = new Map();
      lastTapped = null;
      measuring?.abort();
      measuring = null;
      sectionLengths.value = null;
      if (at)
        await show(at.sectionIndex, {
          fraction: at.scrollFraction,
          textOffset: at.textOffset,
        });
      else
        await show(
          sectionWithWords(0, 1).then((index) => index ?? 0),
          "top",
        );
      // Measured after the book is shown, so that the first section is not kept waiting.
      if (book.value === newBook && !sectionLengths.value && !measuring)
        measureText(newBook);
    },

    close() {
      stopMarking();
      navigation++;
      measuring?.abort();
      measuring = null;
      sectionLengths.value = null;
      book.value?.close();
      shown = null;
      lastTapped = null;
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

    setLanguage(newLanguage) {
      language = newLanguage;
      hasContentCache = new Map();
      if (!mounted || !shown) return;
      // The spans are replaced, so a remembered tap would point at nothing.
      lastTapped = null;
      stopMarking();
      const { content } = mounted.view;
      content.lang = language;
      setDefaultDirection(content, language);
      const first = content.firstElementChild;
      rtl.value = first !== null && getComputedStyle(first).direction === "rtl";
      unwrapChunks(content);
      unwrapWords(content);
      markWords();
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
      if (anchor?.scrollIntoView) scrollToStartOf(anchor);
      else scrollTo({ fraction });
      void showBanners();
      updateProgress();
      updatePart();
    },

    async goTo({ sectionIndex: index, fragment }) {
      if (shown && mounted && index === sectionIndex.value && !busy.value) {
        jumped();
        scrollTo(fragment ? { fragment } : "top");
        // Now, not on the next scroll frame: whoever jumped (Back to my place) reads where the reader landed.
        updateProgress();
        updatePart();
        return;
      }
      await show(index, fragment ? { fragment } : "top");
    },

    async returnTo(place) {
      await show(place.sectionIndex, {
        fraction: place.scrollFraction,
        textOffset: place.textOffset,
      });
    },

    async revealWord({ sectionIndex: index, word, nth }) {
      const here =
        shown && mounted && index === sectionIndex.value && !busy.value;
      if (here) jumped();
      if (!here && !(await show(index, "top"))) return;
      settle();
      if (!mounted) return;
      const spans = wordSpans(mounted.view.content).filter(
        (span) => span.dataset.word === word,
      );
      const span = spans[nth] ?? spans[0];
      if (!span) return;
      releasePlace?.();
      layOutBefore(span);
      span.scrollIntoView?.({ block: "center" });
      // Where the book now is, at once: a jump that waits for the scroll event would seem to have read on from
      // where it landed, and Back to my place would let the place left go (R21, graham-7).
      updateProgress();
      for (const old of mounted.view.content.querySelectorAll(
        `.${FOUND_CLASS}`,
      ))
        old.classList.remove(FOUND_CLASS);
      span.classList.add(FOUND_CLASS);
      const scroller = mounted.scroller;
      const unmark = () => {
        span.classList.remove(FOUND_CLASS);
        scroller.removeEventListener("pointerdown", unmark, true);
      };
      scroller.addEventListener("pointerdown", unmark, true);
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
        a.scrollBy(
          scroller,
          a.screen(scroller) -
            SCREEN_OVERLAP_PX -
            (coveredAtEnd?.(scroller) ?? 0),
          smoothScroll(),
        );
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
        a.scrollBy(
          scroller,
          -(a.screen(scroller) - SCREEN_OVERLAP_PX),
          smoothScroll(),
        );
      } else {
        await readOn(() => reader.previousSection());
      }
    },

    position() {
      const place: ReadingPlace = {
        sectionIndex: sectionIndex.value,
        scrollFraction: scrollFraction(),
      };
      // Read from the page only once the section on screen is the one counted.
      const textOffset =
        shown && mounted && !busy.value
          ? firstWordOffset()
          : shown &&
              typeof shown.arrival === "object" &&
              "fraction" in shown.arrival
            ? shown.arrival.textOffset
            : undefined;
      if (textOffset !== undefined) place.textOffset = textOffset;
      return place;
    },

    screenSpan() {
      if (!mounted || !shown || busy.value) return null;
      const total =
        markedOffsets()?.total ?? mounted.view.content.textContent?.length ?? 0;
      if (total === 0) return null;
      const share = (node: Node) => Math.min(1, offsetOf(node) / total);
      const seen = reader.wordsOnScreen();
      const first = seen[0]?.span;
      const last = seen.at(-1)?.span;
      const from = atSectionStart() || !first ? 0 : share(first);
      const to =
        atSectionEnd() || !last
          ? 1
          : Math.min(
              1,
              (offsetOf(last) + (last.textContent?.length ?? 0)) / total,
            );
      const parts =
        words.parts.length > 1
          ? words.parts.map((part) => ({
              fragment: part.fragment ?? null,
              from: part.start ? share(part.start) : 0,
            }))
          : [];
      return {
        sectionIndex: sectionIndex.value,
        from,
        to: Math.max(from, to),
        parts,
      };
    },

    charsPerScreen() {
      // Vertical text that turns whole pages (story VR7) is measured by its pages.
      if (pages && mounted && shown && !busy.value && !marking.value) {
        const chars = sectionLengths.value?.[sectionIndex.value] ?? 0;
        const { of } = pages.place();
        if (chars > 0 && of >= MEASURED_SCREENS) keepMeasure(chars / of, of);
        return keptMeasure()?.perScreen ?? null;
      }
      if (vertical.value) return null;
      if (!mounted || !shown || busy.value || marking.value || settled())
        return keptMeasure()?.perScreen ?? null;
      const chars = sectionLengths.value?.[sectionIndex.value] ?? 0;
      const total = markedOffsets()?.total ?? 0;
      const screen = mounted.scroller.getBoundingClientRect().height;
      if (chars <= 0 || total <= 0 || screen <= 0)
        return keptMeasure()?.perScreen ?? null;
      // Measured on the paragraphs drawn (guessed-text.ts); on the whole text drawn in a book with its text in no paragraphs.
      const { content } = mounted.view;
      const text = paragraphText(content);
      const inParagraphs = text.drawn.chars + text.guessed.chars >= total / 2;
      const drawnChars = inParagraphs
        ? text.drawn.chars
        : total - text.guessed.chars;
      const screens =
        (inParagraphs
          ? text.drawn.height
          : content.getBoundingClientRect().height - text.guessed.height) /
        screen;
      // A short section's headings and white space make too large a share of it to measure the text by.
      if (drawnChars > 0 && screens >= MEASURED_SCREENS)
        keepMeasure((drawnChars * chars) / total / screens, screens);
      return keptMeasure()?.perScreen ?? null;
    },

    screensLeft() {
      if (pages && mounted && shown && !busy.value) {
        const { at, of } = pages.place();
        return of - at;
      }
      // While the section is marked, its parts are not yet found and its later blocks may be held back.
      if (!mounted || !shown || busy.value || marking.value || vertical.value)
        return null;
      const { scroller, view } = mounted;
      const box = scroller.getBoundingClientRect();
      if (box.height <= 0) return null;
      // The chapter ends where the next part of the file starts, else where the section's text ends.
      const next = words.parts[partOnScreen() + 1]?.start ?? null;
      const end = next
        ? next.getBoundingClientRect().top
        : view.content.getBoundingClientRect().bottom;
      return Math.max(
        0,
        (end - box.bottom + guessedGain(box.bottom, end)) / box.height,
      );
    },

    sectionScreens(index) {
      if (index === sectionIndex.value) measureSection();
      const kept = screensBySection;
      return kept && kept.book === book.value && kept.layout === layoutNow()
        ? (kept.screens.get(index) ?? null)
        : null;
    },

    async markSectionKnown(atEnd: boolean | number = false) {
      const lang = language;
      const found = await partWordsByLevel(atEnd);
      if (!found) return { previous: [], kept: 0, count: 0 };
      const { unknown, kept } = found;
      const previous =
        unknown.size === 0
          ? []
          : await vocabulary.set(
              lang,
              [...unknown].map((word) => ({ word, level: KNOWN })),
            );
      return { previous, kept: kept.size, count: unknown.size };
    },

    async countSectionUnknown(atEnd: boolean | number = false) {
      return (await partWordsByLevel(atEnd))?.unknown.size ?? 0;
    },

    async unknownWordsIn(atEnd: boolean | number = false) {
      return (await partWordsByLevel(atEnd))?.spelled ?? new Set<string>();
    },

    whenMarked,

    mayMarkUnasked(span) {
      return markableUnasked(span, unaskedContext());
    },

    showLead(draw) {
      clearLead();
      const word = mounted ? firstVisibleWord() : null;
      if (!mounted || !word) return null;
      const { content } = mounted.view;
      const { host, body } = partEndBox(content.ownerDocument);
      host.classList.add("hl-lead-row");
      if (mounted.host.dataset.writing)
        host.dataset.writing = mounted.host.dataset.writing;
      blockOf(word, content).before(host);
      draw(body);
      const remove = () => {
        if (lead?.host !== host) return;
        lead = null;
        draw(null);
        // Taken away while in view (Start reading), the paragraph under it comes to the top, where the block began.
        const under = host.nextElementSibling;
        const inView =
          mounted !== null &&
          host.isConnected &&
          host.getBoundingClientRect().bottom >
            mounted.scroller.getBoundingClientRect().top;
        host.remove();
        if (inView && under) {
          releasePlace?.();
          scrollToStartOf(under);
          holdPlace();
        }
      };
      lead = { host, remove };
      releasePlace?.();
      scrollToStartOf(host);
      holdPlace();
      return remove;
    },

    firstWordOnScreen() {
      return firstVisibleWord(shownSpans());
    },

    holdPlace() {
      holdPlace();
    },

    wordsOnScreen() {
      if (!mounted) return [];
      const box = mounted.scroller.getBoundingClientRect();
      if (box.width === 0 && box.height === 0) return [];
      const spans = shownSpans();
      const first = firstVisibleWord(spans);
      const shown: { span: HTMLElement; at: number }[] = [];
      for (
        let i = first ? spans.indexOf(first) : spans.length;
        i < spans.length && onScreen(spans[i]!);
        i++
      )
        shown.push({ span: spans[i]!, at: i });
      return shown;
    },
    markedWordsFrom(from, count) {
      const spans = shownSpans();
      const at = spans.indexOf(from);
      return at < 0 ? [] : spans.slice(at, at + count);
    },

    cycle(span) {
      const now = Number(span.dataset.level) || 0;
      return setLevel(
        span,
        nextLevelOption ? nextLevelOption(now) : nextLevel(levels(), now),
      );
    },

    setLevel,

    firstStop(includeKnown = false) {
      if (!mounted) return null;
      // The mode walks every word of the part: the marking is finished first.
      settle();
      const tapped =
        lastTapped &&
        lastTapped.isConnected &&
        onScreen(lastTapped) &&
        stopsAt(lastTapped, includeKnown)
          ? lastTapped
          : null;
      if (tapped) return { span: tapped, onScreen: true };
      const first = firstVisibleWord(words.spans);
      const from = first ? words.spans.indexOf(first) : 0;
      for (let i = Math.max(0, from); i < words.spans.length; i++) {
        const span = words.spans[i]!;
        if (stopsAt(span, includeKnown))
          return { span, onScreen: onScreen(span) };
      }
      return null;
    },

    endControls(onScreen = false) {
      if (!mounted) return [];
      const { endOffer, end, scroller } = mounted;
      const buttons = [
        ...(endOffer?.row.querySelectorAll<HTMLElement>("button, a[href]") ??
          []),
        end,
      ];
      return buttons.filter(
        (button) =>
          !(button as HTMLButtonElement).disabled &&
          button.getClientRects().length > 0 &&
          (!onScreen || isOnScreen(scroller, button)),
      );
    },

    wordBeside(from, dir, includeKnown = false) {
      // The next word may not be marked yet: the marking is finished first.
      settle();
      const around = partAround(from);
      if (!around) return null;
      const { spans, at } = around;
      for (let i = at + dir; i >= 0 && i < spans.length; i += dir) {
        const span = spans[i]!;
        if (stopsAt(span, includeKnown))
          return { span, onScreen: onScreen(span) };
      }
      return null;
    },

    wordOnLine(from, dir, includeKnown = false) {
      settle();
      const around = partAround(from);
      if (!around) return null;
      const span = wordOnAdjacentLine(
        around.spans,
        from,
        dir,
        vertical.value,
        (s) => stopsAt(s, includeKnown),
      );
      return span ? { span, onScreen: onScreen(span) } : null;
    },

    async crossFrom(from, dir, includeKnown = false) {
      settle();
      const around = partAround(from);
      if (!around) return null;
      const inSection = stopFrom(around.part + dir, dir, includeKnown);
      if (inSection) return inSection;
      // On to the next section that has a stop; none: nothing is shown, and the mode stays on its word.
      const target = sectionWithStop(
        sectionIndex.value + dir,
        dir,
        includeKnown,
      );
      const shownNow = await readOn(() =>
        show(target, dir === 1 ? "top" : "bottom"),
      );
      if (!shownNow || !mounted) return null;
      settle();
      return stopFrom(
        dir === 1 ? 0 : words.parts.length - 1,
        dir,
        includeKnown,
      );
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
      else untracked(holdPlace);
    });
  }
  return reader;
}
