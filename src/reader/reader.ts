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
import { blockOf, type TextRun } from '../text/blocks';
import { chunkBlock, unwrapChunks, DRAWN_SELECTOR } from '../phrases/chunks';
import type { ChunkSource } from '../phrases/recognise';
import { DEFAULT_LEVELS, displayLevel, nextLevel, type LevelConfig } from '../levels/config';
import { KNOWN, UNKNOWN, type Book, type BookLocation, type Level, type Section, type WordLevel } from '../types';
import type { Vocabulary } from '../vocab/vocabulary';
import { forwardEdge, linePosition, scrollAxis, smoothScroll } from './axis';
import { startVerticalPages, type VerticalPages } from './vertical-pages';
import { listenForPageGestures, type GestureScheme, type WordGestureHandlers } from './gestures';
import { freshBlock, isVocabularySpan, markedRuns, markRun, wordRuns, wordSpans } from './highlighter';
import { firstWordOnScreen, insideBox, isOnScreen, runsNearScreen } from './screen-words';
import { watchScroller } from './scroller-watch';
import { buildChapterRows, createChapterRows, sectionNoun } from './chapter-rows';
import { markableUnasked, unaskedContextFor } from './unasked';
import { entriesIn, partEndAfter, sectionParts, type Part } from './parts';
import { createSectionWordIndex } from './section-word-index';
import { createSectionView, partEndBox, type SectionView } from './section-view';
import { afterFrame, whenIdle } from '../browser-turns';
import { frameYield, runSliced, type SliceOptions, type SlicedJob } from './slices';
import { createLevelPainter, previewNextLevel } from './level-paint';
import { measureSections, textProgress, type TextLengthStore } from './text-lengths';
import { markInSlices, stepWhileMarking, type Marking } from './marking-left';
import { stopIn, stopsAt, wordOnAdjacentLine, type StopRule } from './word-stops';
import { createSectionSearch } from './section-search';
import { createPageMeasure } from './page-measure';
import { showsSpread, watchScreenShape } from './screen-shape';
import { holdWhileSettling } from './place-hold';
import { boxOf, followFarText, type FarText } from './far-text';
import { runsHolding } from './split-again';
import { blocksHolding } from './blocks-holding';
import { sectionSize } from './section-size';
import { hasUnlaid, layOutAhead, layOutSome, layOutUpTo, paragraphsLaid } from './late-layout';
import { oncePerTask } from './once-per-task';
import { guessedText, paragraphText } from './guessed-text';
import { textBoxAt, textPointAt } from './text-place';
import { markPlace } from './place-mark';
import { isRightToLeft } from '../text/script';
import { canAnimate, motionEase, motionMs } from '../motion';
import { notePageTurn } from './page-turns';
import { shownLanguageTag } from '../text/chinese-script';
import { createWordTally } from './word-tally';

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
  const inParagraphs = text.drawn.chars + text.guessed.chars >= total / 2;
  const drawnChars = inParagraphs ? text.drawn.chars : total - text.guessed.chars;
  const screens = (inParagraphs ? text.drawn.height : content.getBoundingClientRect().height - text.guessed.height) / screen;
  return drawnChars > 0 && screens >= MEASURED_SCREENS ? { perScreen: (drawnChars * chars) / total / screens, screens } : null;
}

/**
 * The text a place restored by its fraction holds: its word's, or the section's first character for a place kept at the
 * section's start (fraction 0, no word). Without it, a short section not yet drawn to its end is at its start and its
 * end at once, and was held at the end: the starter book reloaded at the end of its first story, the chapter's end card
 * on screen (Must 4.3, 15 Dec).
 */
/**
 * Whether a page is held at its section's end while it settles. A section shorter than the screen is at its start and
 * its end at once: it is held at its start, where its title is, unless it was arrived at from below (Previous from the
 * next section). Held at its end, its text went off the top once the chapter's end was drawn under it (full run, 21 Dec:
 * a one-line chapter opened from Contents showed only its end, and Tab found no word on screen).
 */
function heldAtEnd(atStart: boolean, atEnd: boolean, fromBelow: boolean): boolean {
  return atEnd && (fromBelow || !atStart);
}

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
   * Where the word-by-word mode starts: the word last tapped if it is still on
   * screen and one it stops at, else the first word on screen it stops at (see
   * stopsAt, by the rule: the words not known unless it says otherwise), else the next one after the
   * screen. Null when the section has none from there on.
   */
  firstStop(rule?: StopRule): { span: HTMLElement; onScreen: boolean } | null;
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
  /** The same on the next (dir 1) or previous (dir -1) line, nearest along the line; in vertical text a line is a column. */
  wordOnLine(from: HTMLElement, dir: 1 | -1, rule?: StopRule): { span: HTMLElement; onScreen: boolean } | null;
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

/**
 * Where to scroll once a section is shown. `keep`: the chapter button just pressed back where it
 * was on screen (`line`, see linePosition), so that it can be pressed again without moving.
 */
type Arrival = 'top' | 'bottom' | { fragment: string } | { fraction: number; textOffset?: number; lineShift?: number } | { keep: HTMLElement; line: number };

const SCREEN_OVERLAP_PX = 40;
/** Scroll positions this close to an end count as at the end. */
const END_SLACK_PX = 5;
/** How long a restored place is kept while the page settles (see holdPlace). */
const HOLD_PLACE_MS = 3000;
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
/** The fewest screens a section fills for its text to be measured by (see charsPerScreen). */
const MEASURED_SCREENS = 2;
/** Characters of text a long section opened at its top shows before the rest is laid out: the screen and the next, at small text on a computer. */
const FIRST_SHOWN_CHARS = 10_000;
/** Characters of text put back into the layout each frame after the first screens of a long section are drawn (in browsers without content-visibility). */
const PUT_BACK_CHARS = 15_000;
/** Characters of text of a long section's far paragraphs laid out each frame once its words are marked (late-layout.ts). */
const LAY_OUT_CHARS = 8_000;
/** Words read per step while Mark known collects the unknown words of a long part. */
const COLLECT_STEP = 2000;
/** How many blocks, from the first on screen, rechunk draws again at once: a phone screen holds a few paragraphs. */
const RECHUNK_AT_ONCE = 12;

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

/** Whether a long section may leave its far paragraphs unlaid (content-visibility, book-words.css; see late-layout.ts). */
function laysOutLate(): boolean {
  return typeof CSS !== 'undefined' && typeof CSS.supports === 'function' && CSS.supports('content-visibility', 'auto');
}

/** The buttons that can be pressed now: shown and not greyed out; with `onScreen`, only those in the scroller's view. */
function pressable(buttons: HTMLElement[], scroller: HTMLElement, onScreen: boolean): HTMLElement[] {
  return buttons.filter((button) => !(button as HTMLButtonElement).disabled && button.getClientRects().length > 0 && (!onScreen || isOnScreen(scroller, button)));
}

/**
 * Where a title page block stands on screen as it is taken away. Measured before the block is emptied: empty, it has
 * no height and never counted as in view, so the hold on the place taken when the block was shown went on and put the
 * first paragraph back where it had been, a screen below the top, with the text before it on screen (a press with no
 * pointer, as a screen reader or a test makes; 17 Dec). The caller lets that hold go first: the block's room goes, and
 * the page's offset already puts what was under it where the block began. Only a block scrolled partly away
 * (`scrolledInto`) brings the paragraph to the top by a scroll.
 */
function leadInView(host: HTMLElement, scroller: HTMLElement | null, vertical: boolean): { inView: boolean; scrolledInto: boolean } {
  if (scroller === null || !host.isConnected) return { inView: false, scrolledInto: false };
  const box = host.getBoundingClientRect();
  const screen = scroller.getBoundingClientRect();
  const inView = box.bottom > screen.top;
  const scrolledInto = inView && (vertical ? box.right > screen.right + 1 : box.top < screen.top - 1);
  return { inView, scrolledInto };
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
  /** Characters of text per section of the open book, once measured; the measuring in progress. */
  const sectionLengths = signal<readonly number[] | null>(null);
  let measuring: AbortController | null = null;
  /** The word last tapped, where the word-by-word mode starts. */
  let lastTapped: HTMLElement | null = null;
  /** The shown section's word spans in document order, and its parts as ranges of them; rebuilt with the spans. */
  let words: { spans: HTMLElement[]; parts: Part[] } = { spans: [], parts: [] };
  /** The part on screen. */
  let partIndex = 0;
  /** The marking of the shown section's words that is still running. */
  let markJob: SlicedJob | null = null;
  /** What the marking job running now has left to mark (marking-left.ts). */
  let leftToMark: { job: SlicedJob; left: Marking } | null = null;
  /** The saved phrases being drawn again, block by block (rechunk). */
  let chunkJob: SlicedJob | null = null;
  /** The shown section's word spans (every piece) by word, filled as they are made (see markWords). */
  let spansByWord = new Map<string, HTMLElement[]>();
  /** The counts of the part shown, kept to count again only what a mark changed. */
  const tally = createWordTally();
  const { shownSpans, markedOffsets, offsetOf, partSpans, partOf, stopFrom, partAround, stopBeside, positionOf } = createSectionWordIndex({
    content: () => mounted?.view.content ?? null,
    words: () => words,
    marking: () => markJob !== null,
  });
  /** Paints the levels of changed words on their spans, then counts (level-paint.ts). */
  const painter = createLevelPainter({ spansOf: () => spansByWord, levelOf: (word) => vocabulary.level(language, word), painted: countChanged, firstOnScreen: () => firstVisibleWord(words.spans), slices });
  /** The next / previous section press being loaded; a second press meanwhile does nothing. */
  let stepping: Promise<void> | null = null;
  /** Stops keeping a restored place (see holdPlace). */
  let releasePlace: (() => void) | null = null;
  /** The measure of charsPerScreen kept for the open book at the layout on screen. */
  const pageMeasure = createPageMeasure(() => book.value, () => (mounted ? layoutNow() : null));
  /** Bumped when charsPerScreen is measured, once idle (perScreenMeasure): what counts pages works them out again. */
  const pageMeasured = signal(0);
  const measurePageLater = onceIdle(() => {
    if (!mounted || !shown || busy.value || marking.value || vertical.value || pageMeasure.settled()) return;
    const taken = perScreenMeasure(mounted.view.content, mounted.scroller, sectionLengths.value?.[sectionIndex.value] ?? 0, markedOffsets()?.total ?? 0);
    if (taken && pageMeasure.keep(taken.perScreen, taken.screens)) pageMeasured.value++;
  });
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
  function holdPlace(textOffset?: number, lineShift = 0, fromBelow = false): void {
    releasePlace?.();
    if (!mounted || !laidOut()) return;
    const { scroller, view } = mounted;
    // A restored place is its word: held by its text (which outlives the marking of words), so that a late font that
    // rewraps the lines keeps that word's line at the top, not the line before it.
    const placeBox = () => (textOffset === undefined ? null : textBoxAt(view.content, textOffset));
    // A restored word near the end of a section whose end is not drawn yet (the chapter's end card comes a frame
    // later) is held too: the scroll stops short at the end meanwhile, which is not the reader's place (bug check, 4 Dec:
    // after an update, the page opened at the chapter's end). It is brought to the top once there is room.
    const restored = textOffset !== undefined && placeBox() !== null;
    // The words on screen are marked between the scroll to the place and this hold. Without scroll anchoring (Safari)
    // that can move the place down by several lines (place:reopenedBookShowsTheSameFirstWordWithoutScrollAnchoring,
    // 786 px at 22 px text), so the place is put back at the top before its line is taken.
    if (restored) scrollToText(textOffset, lineShift);
    // A place at the section's first character is its start, with the row above the text: the page stays at its top
    // as the section is drawn. It is not its end, though a section not drawn yet is at both (a starter book opened on
    // its first story went to the story's end once the chapter's end card was drawn below it, Mac run of 6 Dec).
    if (textOffset === 0) return axis().setOffset(scroller, 0);
    // A place given by its text before that text is laid out: brought to the top once it is.
    const waiting = textOffset !== undefined && !restored;
    const atEnd = !restored && !waiting && heldAtEnd(atSectionStart(), atSectionEnd(), fromBelow);
    // A page at the section's start, with the row above the text, stays at its start: holding its first word let a
    // rewrap (a larger text size) move the page by a pixel, the place was then saved as that word, and the next
    // visit opened with the chapter's title scrolled away (surprise probe, laptop, 10 Dec).
    const atStart = !restored && !waiting && !atEnd && atSectionStart();
    const word = atEnd || atStart || waiting ? null : firstVisibleWord();
    if (!atEnd && !atStart && !word && !restored && !waiting) return;
    const held = () => placeBox() ?? word?.getBoundingClientRect() ?? null;
    const lineOf = () => {
      const box = held();
      return box ? linePosition(box, vertical.value).line : 0;
    };
    const at = lineOf();
    const short = restored && atSectionEnd();
    const keep = () => {
      const a = axis();
      if ((short || waiting) && placeBox()) return scrollToText(textOffset!, lineShift);
      if (waiting) return;
      if (atEnd) {
        if (a.range(scroller) - a.offset(scroller) >= 1) a.setOffset(scroller, a.range(scroller));
        return;
      }
      if (atStart) {
        if (a.offset(scroller) !== 0) a.setOffset(scroller, 0);
        return;
      }
      if (placeBox() === null && !word?.isConnected) return stop();
      const moved = lineOf() - at;
      if (Math.abs(moved) >= 1) a.setOffset(scroller, a.offset(scroller) + moved);
    };
    // Held while the text and the chapter's end change size (the end is drawn once its words are counted: a place at
    // the end stays at the end below it) and the fonts arrive; see place-hold.ts.
    const watched = mounted.endOffer ? [view.content, mounted.endOffer.row] : [view.content];
    const stop: () => void = holdWhileSettling(scroller, watched, keep, {
      offset: () => axis().offset(scroller),
      halfScreen: () => (vertical.value ? scroller.clientWidth : scroller.clientHeight) / 2,
      ms: HOLD_PLACE_MS,
      onReleased: () => {
        if (releasePlace === stop) releasePlace = null;
      },
    });
    releasePlace = stop;
  }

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
      if (before !== null && Math.abs(index - before) === 1) turnChapter();
      readAhead(b, index, token);
      return true;
    } finally {
      if (token === navigation) busy.value = false;
    }
  }

  /**
   * The next or previous chapter's title arrives (motion round 3 done wide, 9 Dec: the film title card, first for 25 of
   * 66 readers ranking from pictures and least wanted by none; Ane found the 24 px turn it replaces too quick to
   * notice). The chapter is there at once and readable; only its heading, the first one on screen, comes in a fifth
   * larger and faded, and settles to its place over --dur-notice, so the eye lands on where it now is. Only the
   * heading's transform and opacity change: nothing is laid out again, and the chapter buttons, one just pressed, stay
   * under the finger (2.1). A jump from Contents shows the chapter at once, as before.
   */
  function turnChapter(): void {
    const text = mounted?.view.content;
    if (!text || !canAnimate(text) || !laidOut()) return;
    const heading = chapterHeading(text);
    if (!heading) return;
    const style = getComputedStyle(heading);
    const centred = style.textAlign === 'center';
    const rightToLeft = style.direction === 'rtl';
    const align = style.textAlign;
    const startSide = align === 'right' || (align === 'end' && !rightToLeft) || (align !== 'left' && align !== 'end' && rightToLeft) ? 'right' : 'left';
    heading.style.transformOrigin = vertical.value ? 'right top' : centred ? 'center top' : `${startSide} top`;
    heading.animate([{ transform: 'scale(1.2)', opacity: 0 }, { transform: 'none', opacity: 1 }], {
      duration: motionMs('--dur-notice'),
      easing: motionEase('--ease-arrive'),
    });
  }

  /** The chapter's own heading: the first h1 to h4 that starts within the first screen of the text, if any. */
  function chapterHeading(text: HTMLElement): HTMLElement | null {
    const screen = mounted?.scroller.getBoundingClientRect();
    if (!screen) return null;
    for (const heading of text.querySelectorAll<HTMLElement>('h1, h2, h3, h4')) {
      const box = heading.getBoundingClientRect();
      if (box.width + box.height === 0) continue;
      const within = vertical.value ? box.right > screen.left : box.top < screen.bottom;
      return within ? heading : null;
    }
    return null;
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

  /** What a page's length depends on, besides the book: the reader's screen, text size, line spacing and typeface. */
  const layoutNow = oncePerTask((): string => {
    if (!mounted) return '';
    const style = getComputedStyle(mounted.view.content);
    return [mounted.scroller.clientWidth, mounted.scroller.clientHeight, style.fontSize, style.lineHeight, style.fontFamily, vertical.value].join('|');
  });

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
    return ((guessed.chars * chars) / total / perScreen) * screen - guessed.height;
  }

  /** The screens each section shown filled, for the book at a layout (see sectionScreens). */
  let screensBySection: { book: Book; layout: string; screens: Map<number, number> } | null = null;

  /** The screens a section was measured to fill at this layout (measureSection), or null. */
  function keptScreens(index: number): number | null {
    const kept = screensBySection;
    return kept && kept.book === book.value && kept.layout === layoutNow() ? (kept.screens.get(index) ?? null) : null;
  }

  /** What the shown section was measured at: taken again only when it changed, not at every scrolled frame (14 Dec). */
  let measuredAt: string | null = null;

  /** Note the screens the shown section fills, once its words are marked and its parts found. */
  function measureSection(): void {
    const b = book.value;
    if (!b || !mounted || !shown || busy.value || marking.value || (vertical.value && !pages)) return;
    const layout = layoutNow();
    if (!screensBySection || screensBySection.book !== b || screensBySection.layout !== layout) screensBySection = { book: b, layout, screens: new Map() };
    let screens: number;
    if (pages) screens = pages.place().of;
    else {
      const at = [sectionIndex.value, layout, mounted.view.content.getBoundingClientRect().height, paragraphsLaid(), markedOffsets()?.total ?? 0, sectionLengths.value?.[sectionIndex.value] ?? 0, reader.charsPerScreen() ?? 0].join('|');
      if (at === measuredAt && screensBySection.screens.has(sectionIndex.value)) return;
      measuredAt = at;
      // From the top of what scrolls, as screensLeft counts from the screen: on the first, one screen fewer.
      const { scroller } = mounted;
      const box = scroller.getBoundingClientRect();
      const content = mounted.view.content.getBoundingClientRect();
      if (box.height <= 0) return;
      screens = (content.bottom - (box.top - scroller.scrollTop) + guessedGain(content.top, content.bottom)) / box.height;
    }
    screensBySection.screens.set(sectionIndex.value, screens);
  }

  /**
   * Before the page is taken to node (to the section's end with none), the paragraphs above it are laid out: see
   * late-layout.ts. Chrome's scroll anchoring missed too, once in twelve steps back up from a reopened place (115 px).
   */
  function layOutBefore(node: Node | null): void {
    if (!mounted || mounted.view.content.dataset.hlLong === undefined) return;
    farText?.bringBackAround(node);
    layOutUpTo(mounted.view.content, node);
  }

  /**
   * Once a scroll rests, lay out the paragraphs above the screen that were passed too fast to be drawn, keeping the
   * first word on screen where it is (late-layout.ts): scrolling back up then never meets a paragraph that grows.
   */
  function layOutPassed(): boolean {
    if (!mounted || vertical.value || mounted.view.content.dataset.hlLong === undefined) return false;
    farText?.follow();
    const word = firstVisibleWord(words.spans);
    if (!word) return false;
    const before = word.getBoundingClientRect().top;
    if (!layOutUpTo(mounted.view.content, word)) return false;
    const moved = word.getBoundingClientRect().top - before;
    if (Math.abs(moved) >= 1) axis().setOffset(mounted.scroller, axis().offset(mounted.scroller) + moved);
    return true;
  }

  /** Lay the host out top to bottom when the setting is on and the open book asks for it; the scroller then scrolls sideways. */
  function applyLayout(): void {
    vertical.value = verticalText && book.value?.vertical === true;
    if (!mounted) return;
    const { scroller, host } = mounted;
    // writing-mode on the scroller makes it scroll sideways from the right edge; the host and the shadow root inherit it.
    scroller.style.writingMode = vertical.value ? 'vertical-rl' : '';
    // The scroller's margins in vertical text are in style.css (.epub-scroller[data-writing]): 32 px from the screen's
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
      onPage: () => updateProgress(),
      // Wider than a phone, two pages side by side (story VR11).
      spread: showsSpread,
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
      stopLayingOutAhead();
      farText?.stop();
      farText = null;
      if (shown.long && laysOutLate()) view.content.dataset.hlLong = '';
      else delete view.content.dataset.hlLong;
      // A long section opened at its top shows its first screens first; elsewhere its place needs the whole layout.
      const holds = shown.arrival === 'top' && shown.long && onScreen;
      view.show(shown.section, holds ? FIRST_SHOWN_CHARS : undefined);
      // Set before the marking starts, which counts the words once every block is back (see markWords).
      puttingBack = holds ? putBackHeld(navigation) : Promise.resolve();
      if (view.content.dataset.hlLong !== undefined) stopLayingOutAhead = layOutAhead(view.content, mounted.scroller, () => vertical.value);
      // A section marked at once is marked before its place is set: words wrapped after it would make the
      // browser's scroll anchoring move the page, and show its scrollbar, which then takes taps at the edge.
      const atOnce = marksAtOnce();
      if (atOnce) markWords();
      const first = view.content.firstElementChild;
      rtl.value = first !== null && getComputedStyle(first).direction === 'rtl';
      // Before the position is set: the rows take their room at once (see hideBanners), so the text does not shift afterwards.
      void showBanners();
      releasePlace?.();
      scrollTo(shown.arrival);
      if (!atOnce) markWords();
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

  /** Stops laying out a long section's paragraphs as they come near the screen (late-layout.ts layOutAhead). */
  let stopLayingOutAhead = (): void => {};
  /** The shown long section's paragraphs left out of the layout while far from the screen, once all are laid out (far-text.ts). */
  let farText: FarText | null = null;

  /** Lay out the rest of a long section's far paragraphs a slice a frame, so none is drawn late on a fast scroll (late-layout.ts). */
  async function layOutRest(token: number): Promise<void> {
    let more = true;
    while (more) {
      await drawFrame();
      if (token !== navigation || !mounted || mounted.view.content.dataset.hlLong === undefined) return;
      more = layOutSome(mounted.view.content, mounted.scroller, vertical.value, LAY_OUT_CHARS);
      // layOutSome stops at a paragraph above the screen: those are laid out keeping the text still, and then the rest.
      // Far text is measured only once every paragraph has its real height (22 Dec 2026: 653 were left at guessed ones).
      if (!more && hasUnlaid(mounted.view.content)) more = layOutPassed();
    }
    pagesChanged.value++;
    if (vertical.value || !mounted) return;
    const far = (farText = followFarText(mounted.view.content, mounted.scroller));
    void whenIdle().then(() => token === navigation && far === farText && far.start());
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
  const unaskedContext = () => unaskedContextFor(language, ordinaryWord, spansByWord);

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
    const unknown = new Set<string>();
    const kept = new Set<string>();
    const spelled = new Set<string>();
    const context = unaskedContext();
    const collect = (i: number) => {
      for (const span of spans.slice(i * COLLECT_STEP, (i + 1) * COLLECT_STEP)) {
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
    // One slice a frame: this count follows each mark the reader makes, and frames held back for it broke up the
    // mark's own motion in a long chapter (thread "Smooth the word-marking animation", 10 Dec).
    else if (!(await runSliced(steps, collect, { ...slices, yieldTo: slices?.yieldTo ?? frameYield(0) }).done) || stale()) return null;
    return { unknown, kept, spelled };
  }

  /** Texts split otherwise while the section was being marked: their blocks are split again once it is (marked). */
  let splitAfterMarking: string[] = [];

  /**
   * Split again only the blocks of the shown, marked section that hold one of `texts` (a correction made or undone:
   * "Ginny Ahora" given back as Ginny and ahora). Splitting the whole section again for it froze the page for seconds
   * at a phone's speed (13 Dec 2026, the first opening after an update that gave names back).
   */
  function splitAgainWhere(texts: readonly string[]): void {
    if (!mounted) return;
    const content = mounted.view.content;
    const runs = runsHolding(markedRuns(content), texts);
    if (runs.length === 0) return;
    lastTapped = null;
    const lang = language;
    const levelOf = (word: string) => vocabulary.level(lang, word);
    const patterns = chunks?.patterns(lang) ?? null;
    for (const run of runs) {
      const fresh = freshBlock(run, content, WRAPPERS);
      if (!fresh) continue;
      const made: HTMLElement[] = [];
      markRun(fresh.run, lang, levelOf, (span) => made.push(span));
      if (patterns) chunkBlock(made, patterns);
      fresh.commit();
    }
    // The words found anew: every span by its word, then the section's words, parts and counts.
    spansByWord = new Map();
    for (const span of content.querySelectorAll<HTMLElement>('.hl-word')) {
      const word = span.getAttribute('data-word') ?? '';
      const list = spansByWord.get(word);
      if (list) list.push(span);
      else spansByWord.set(word, [span]);
    }
    marked();
    countWords();
  }

  /** What marking puts around the book's text: word spans and drawn phrases. */
  const WRAPPERS = `.hl-word, ${DRAWN_SELECTOR}`;

  /** Drop the marking and the repaint in progress, and what was found from the spans. */
  function stopMarking(): void {
    splitAfterMarking = [];
    markJob?.cancel();
    markJob = null;
    chunkJob?.cancel();
    chunkJob = null;
    painter.cancel();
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
  function markWords({ again = false } = {}): void {
    if (!mounted) return;
    const content = mounted.view.content;
    // Split again (another analyser, the reader's corrections): each block's old marking is taken off just before it
    // is marked anew, the screen's blocks first, so no step goes through the whole section at once.
    const runs = again ? markedRuns(content) : wordRuns(content);
    const lang = language;
    const levelOf = (word: string) => vocabulary.level(lang, word);
    const index = spansByWord;
    const remember = (span: HTMLElement, word = span.dataset.word ?? '') => {
      const list = index.get(word);
      if (list) list.push(span);
      else index.set(word, [span]);
    };
    // Each block's saved phrases are drawn as soon as its words are marked, with the patterns of the moment.
    const markOne = (run: TextRun, onSpan: (span: HTMLElement) => void) => {
      const patterns = chunks?.patterns(lang) ?? null;
      if (!patterns) {
        markRun(run, lang, levelOf, onSpan);
        return;
      }
      const made: HTMLElement[] = [];
      markRun(run, lang, levelOf, (span) => {
        onSpan(span);
        made.push(span);
      });
      chunkBlock(made, patterns);
    };
    const mark = (run: TextRun) => {
      if (!again) return markOne(run, (span) => remember(span));
      const fresh = freshBlock(run, content, WRAPPERS);
      if (!fresh) return;
      const made: HTMLElement[] = [];
      markOne(fresh.run, (span) => made.push(span));
      // A block split as before stays on the page: its own spans are the ones to remember.
      const kept = fresh.commit();
      for (const span of made) remember(kept?.get(span) ?? span);
    };
    // Split again, even a section of ordinary length goes in slices: it is on the page already, and the reader reading.
    const [from, near] = again && mounted && laidOut() ? runsNearScreen({ scroller: mounted.scroller, content, vertical: vertical.value }, runs) : runsOnScreen(runs);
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
    const parts = sectionParts(mounted.view.content, [], book.value ? entriesIn(book.value.toc, sectionIndex.value) : []);
    batch(() => {
      marking.value = true;
      markProgress.value = (to - from) / total;
      counts.value = noCounts(untracked(levels));
      partLabel.value = parts.length === 1 ? (parts[0]?.label ?? null) : null;
      partFragment.value = undefined;
    });
    const { job, left } = markInSlices(rest, { afterScreen: runs.length - to, again, onePart: parts.length <= 1 }, mark, {
      ...slices,
      onProgress: (done) => {
        if (markJob === job) markProgress.value = (to - from + done) / total;
      },
    });
    markJob = job;
    leftToMark = { job, left };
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
    // Its words are wrapped now, so a paragraph laid out from here on is laid out once.
    void layOutRest(navigation);
    if (splitAfterMarking.length > 0) splitAgainWhere(splitAfterMarking.splice(0));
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
    if (painter.finish()) countWords();
    chunkJob?.finish();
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
    return !laidOut() || !shown?.long;
  }

  /** The runs to mark before the section is drawn, as a range [from, to): those on screen and a screen's worth either side. */
  function runsOnScreen(runs: TextRun[]): [number, number] {
    if (!mounted || marksAtOnce()) return [0, runs.length];
    return runsNearScreen({ scroller: mounted.scroller, content: mounted.view.content, vertical: vertical.value }, runs);
  }


  /**
   * Draw the saved phrases of the shown section anew (they or the dictionary
   * forms changed), block by block: each block's chunks are taken away and its
   * marked words matched again. The blocks on screen go first, at once; the
   * rest in slices, so that a long chapter never holds the page (12 Dec: half a
   * second at a phone's speed, each time the app opened and the table of forms
   * arrived). Words still to be marked are matched when they are. A block done
   * twice comes out the same, so marking beside it does no harm.
   */
  function rechunk(words?: readonly string[]): void {
    if (!mounted || !chunks) return;
    const { content } = mounted.view;
    const patterns = chunks.patterns(language);
    if (!patterns && content.querySelector(DRAWN_SELECTOR) === null) return;
    // Forms of some words arrived: only the blocks holding them can match differently (blocksHolding).
    const only = words && !chunkJob ? blocksHolding(words, spansByWord, content, firstVisibleWord()) : null;
    chunkJob?.cancel();
    chunkJob = null;
    let shownFirst = only ?? [];
    if (!only) {
      const blocks: Element[] = [];
      let firstOnScreen = 0;
      const onScreen = firstVisibleWord();
      for (const span of content.querySelectorAll<HTMLElement>('.hl-word')) {
        const own = blockOf(span, content);
        if (own !== blocks[blocks.length - 1]) blocks.push(own);
        if (span === onScreen) firstOnScreen = blocks.length - 1;
      }
      shownFirst = [...blocks.slice(firstOnScreen), ...blocks.slice(0, firstOnScreen)];
    }
    const redraw = (block: Element) => {
      if (!block.isConnected) return;
      if (block.querySelector(DRAWN_SELECTOR)) unwrapChunks(block);
      if (!patterns) return;
      const pieces = [...block.querySelectorAll<HTMLElement>('.hl-word')].filter((span) => blockOf(span, content) === block);
      if (pieces.length > 1) chunkBlock(pieces, patterns);
    };
    const atOnce = Math.min(shownFirst.length, RECHUNK_AT_ONCE);
    for (let i = 0; i < atOnce; i++) redraw(shownFirst[i]!);
    const rest = shownFirst.slice(atOnce);
    if (rest.length === 0) return;
    const job = runSliced(rest.length, (i) => redraw(rest[i]!), slices);
    chunkJob = job;
    void job.done.then(() => {
      if (chunkJob === job) chunkJob = null;
    });
  }

  /** Resolves when the shown section is marked and painted. */
  async function whenMarked(): Promise<void> {
    for (let job = markJob ?? painter.job; job; job = markJob ?? painter.job) {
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
    if (!mounted || markJob || busy.value || atSectionStart() || atSectionEnd()) return scrollFraction();
    // Nothing laid out (a hidden page): no word is on screen more than another.
    const box = mounted.scroller.getBoundingClientRect();
    if (box.width === 0 && box.height === 0) return scrollFraction();
    const offsets = markedOffsets();
    if (!offsets || offsets.total === 0) return scrollFraction();
    const first = firstVisibleWord(words.spans);
    const at = first ? offsets.of(first) : undefined;
    return at === undefined ? scrollFraction() : Math.min(1, at / offsets.total);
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
    const again = mounted ? tally.again([words.spans, partIndex], changed, (word) => spansByWord.get(word)) : null;
    if (again) counts.value = again;
    else countWords();
  }

  /** Show a kept place, and mark its line in the margin when it is inside a section (motion round 3, place-mark.ts). */
  async function showPlace(place: ReadingPlace): Promise<void> {
    const shownHere = await show(place.sectionIndex, { fraction: place.scrollFraction, textOffset: place.textOffset, lineShift: place.lineShift });
    if (shownHere && mounted && place.textOffset !== undefined && place.textOffset > 0) markPlace(mounted.view.content, mounted.scroller, place.textOffset);
  }

  function scrollTo(arrival: Arrival): void {
    if (!mounted) return;
    const { scroller, view } = mounted;
    const a = axis();
    if (arrival === 'top') a.setOffset(scroller, 0);
    else if (arrival === 'bottom') {
      layOutBefore(null);
      a.setOffset(scroller, a.range(scroller));
    } else if ('keep' in arrival) {
      layOutBefore(null);
      keepOnScreen(arrival);
    } else if ('fraction' in arrival) {
      layOutBefore(arrival.textOffset === undefined ? null : (textPointAt(view.content, arrival.textOffset)?.node ?? null));
      a.setOffset(scroller, arrival.fraction * a.range(scroller));
      if (arrival.textOffset !== undefined) scrollToText(arrival.textOffset, arrival.lineShift);
    }
    else {
      const target = view.content.querySelector(`#${CSS.escape(arrival.fragment)}`);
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
    for (let box = mounted.scroller.parentElement; box; box = box.parentElement) around.push({ box, top: box.scrollTop, left: box.scrollLeft });
    const page = mounted.scroller.ownerDocument.scrollingElement;
    if (page && !around.some((a) => a.box === page)) around.push({ box: page, top: page.scrollTop, left: page.scrollLeft });
    element.scrollIntoView({ block: 'start' });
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
  function keepOnScreen({ keep, line }: { keep: HTMLElement; line: number }): void {
    if (!mounted) return;
    const { scroller } = mounted;
    const a = axis();
    a.setOffset(scroller, 0);
    a.setOffset(scroller, Math.min(a.range(scroller), Math.max(0, lineOfButton(keep) - line)));
  }

  /** Whether the place is a kept button scrolled into the section: that place is held while the page settles, as the end is. */
  function keptBelowTheTop(arrival: Arrival): boolean {
    return typeof arrival === 'object' && 'keep' in arrival && !!mounted && axis().offset(mounted.scroller) > 0;
  }

  /** The box above the first paragraph (showLead), while it is there. */
  let lead: { host: HTMLElement; remove: () => void } | null = null;
  function clearLead(): void {
    lead?.remove();
  }

  function showBanners(): Promise<void> {
    // As hideBanners: a block above the first paragraph whose section went is taken with it.
    if (mounted && !lead?.host.isConnected) clearLead();
    return chapterRows.show();
  }

  /** Hide the chapter rows (chapter-rows.ts); with `rows`, no book is open and the rows go too. */
  function hideBanners(rows = false): void {
    if (!mounted) return;
    chapterRows.hide(rows);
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
    return firstWordOnScreen({ scroller: mounted.scroller, content: mounted.view.content, vertical: vertical.value, busy: busy.value }, spans);
  }

  /**
   * Put the start of the line that holds the character at offset at the
   * start of the screen (its top, or its right edge in vertical text). Does
   * nothing when the section's text is shorter or not laid out.
   */
  /** Bring the text at `offset` to the top of the page, or `lineShift` of its lines below (above, when negative) the top. */
  function scrollToText(offset: number, lineShift = 0): void {
    if (!mounted) return;
    const { scroller, view } = mounted;
    const point = textPointAt(view.content, offset);
    layOutBefore(point?.node ?? null);
    const box = textBoxAt(view.content, offset);
    if (!box) return;
    const screen = scroller.getBoundingClientRect();
    const a = axis();
    const shift = lineShift === 0 ? 0 : lineShift * lineHeightAt(point?.node ?? null, box);
    a.setOffset(scroller, a.offset(scroller) + (vertical.value ? screen.right - box.right : box.top - screen.top) - shift);
  }

  /** The line height of the text around `node` (its box's height when none is set). */
  function lineHeightAt(node: Node | null, box: DOMRect): number {
    const element = node instanceof Element ? node : (node?.parentElement ?? null);
    const line = element ? parseFloat(getComputedStyle(element).lineHeight) : NaN;
    return Number.isFinite(line) && line > 0 ? line : vertical.value ? box.width : box.height;
  }

  /** How far the first word on screen sits from the top of the page, in its lines (see ReadingPlace.lineShift). */
  function firstWordShift(): number | undefined {
    if (!mounted || atSectionStart() || atSectionEnd()) return undefined;
    const word = firstVisibleWord();
    if (!word) return undefined;
    const box = word.getBoundingClientRect();
    const screen = mounted.scroller.getBoundingClientRect();
    const px = vertical.value ? screen.right - box.right : box.top - screen.top;
    return Math.round((px / lineHeightAt(word, box)) * 100) / 100;
  }

  /** Whether the page is scrolled to the end of the section, with the row of chapter buttons on screen. */
  function atSectionEnd(): boolean {
    return mounted !== null && axis().range(mounted.scroller) - axis().offset(mounted.scroller) < 1;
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
    if (!mounted) return shown && typeof shown.arrival === 'object' && 'fraction' in shown.arrival ? shown.arrival.fraction : 0;
    const a = axis();
    const range = a.range(mounted.scroller);
    return range > 0 ? Math.min(1, a.offset(mounted.scroller) / range) : 0;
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
        onGoOn: () => void readOn(() => reader.nextSection()),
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
          lastTapped = span;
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
      });
      const unsubscribe = vocabulary.subscribe((change) => {
        if (change.language !== language || !mounted) return;
        painter.repaint(change.all ? [...spansByWord.keys()] : [...change.entries.map((entry) => entry.word), ...(change.forms ?? [])], !change.all && !change.moved && !change.merged);
      });
      const stopChunks = chunks?.subscribe((changed, words) => {
        if (changed === language) rechunk(words);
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
        releasePlace?.();
        stopMarking();
        stopLayingOutAhead();
        farText?.stop();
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
      search.forget();
      lastTapped = null;
      measuring?.abort();
      measuring = null;
      sectionLengths.value = null;
      if (at) await showPlace(at);
      else await show(search.withWords(0, 1).then((index) => index ?? 0), 'top');
      // Measured after the book is shown, so that the first section is not kept waiting.
      if (book.value === newBook && !sectionLengths.value && !measuring) measureText(newBook);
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

    setLanguage(newLanguage, texts) {
      const same = newLanguage === language;
      language = newLanguage;
      search.forget();
      if (!mounted || !shown) return;
      if (same && texts) {
        // A section still being marked is finished first, not marked anew from its start (23 Dec 2026).
        if (!marking.value && !busy.value) return splitAgainWhere(texts);
        return void splitAfterMarking.push(...texts);
      }
      // The spans are replaced, so a remembered tap would point at nothing.
      lastTapped = null;
      stopMarking();
      const { content } = mounted.view;
      content.lang = shownLanguageTag(language, shown.section.html);
      setDefaultDirection(content, language);
      const first = content.firstElementChild;
      rtl.value = first !== null && getComputedStyle(first).direction === 'rtl';
      markWords({ again: true });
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
      farText?.stop();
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
      releasePlace?.();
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

    screenSpan() {
      if (!mounted || !shown || busy.value) return null;
      const total = markedOffsets()?.total ?? mounted.view.content.textContent?.length ?? 0;
      if (total === 0) return null;
      const share = (node: Node) => Math.min(1, offsetOf(node) / total);
      const seen = reader.wordsOnScreen();
      const first = seen[0]?.span;
      const last = seen.at(-1)?.span;
      if (!last && lead !== null && !atSectionEnd()) return null;
      const from = atSectionStart() || !first ? 0 : share(first);
      const to = atSectionEnd() || !last ? 1 : Math.min(1, (offsetOf(last) + (last.textContent?.length ?? 0)) / total);
      const parts = words.parts.length > 1 ? words.parts.map((part) => ({ fragment: part.fragment ?? null, from: part.start ? share(part.start) : 0 })) : [];
      return { sectionIndex: sectionIndex.value, from, to: Math.max(from, to), parts };
    },

    charsPerScreen() {
      // Vertical text that turns whole pages (story VR7) is measured by its pages.
      if (pages && mounted && shown && !busy.value && !marking.value) {
        const chars = sectionLengths.value?.[sectionIndex.value] ?? 0;
        const { of } = pages.place();
        if (chars > 0 && of >= MEASURED_SCREENS) pageMeasure.keep(chars / of, of);
        return pageMeasure.kept()?.perScreen ?? null;
      }
      if (vertical.value) return null;
      void pageMeasured.value;
      if (!mounted || !shown || busy.value || marking.value || pageMeasure.settled()) return pageMeasure.kept()?.perScreen ?? null;
      measurePageLater();
      return pageMeasure.kept()?.perScreen ?? null;
    },

    screensLeft() {
      if (pages && mounted && shown && !busy.value) {
        const { at, of } = pages.place();
        return of - at;
      }
      // While the section is marked, its parts are not yet found and its later blocks may be held back.
      if (!mounted || !shown || busy.value || marking.value || vertical.value) return null;
      const { scroller, view } = mounted;
      const box = scroller.getBoundingClientRect();
      if (box.height <= 0) return null;
      // The chapter ends where the next part of the file starts, else where the section's text ends.
      const next = words.parts[partOnScreen() + 1]?.start ?? null;
      // A whole section already measured: its screens as Contents counts them, less those above the screen's foot, so
      // that its first page says one page fewer than Contents, whatever the guessed heights below came to since (B2).
      const kept = next ? null : keptScreens(sectionIndex.value);
      if (kept !== null) return Math.max(0, kept - (scroller.scrollTop + box.height) / box.height);
      const end = next ? boxOf(next).top : view.content.getBoundingClientRect().bottom;
      return Math.max(0, (end - box.bottom + guessedGain(box.bottom, end)) / box.height);
    },

    sectionScreens(index) {
      if (index === sectionIndex.value) measureSection();
      return keptScreens(index);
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
      host.classList.add('hl-lead-row');
      if (mounted.host.dataset.writing) host.dataset.writing = mounted.host.dataset.writing;
      blockOf(word, content).before(host);
      draw(body);
      const remove = () => {
        if (lead?.host !== host) return;
        lead = null;
        // Taken away while in view (Start reading), the paragraph under it comes to the top, where the block began.
        const under = host.nextElementSibling;
        const { inView, scrolledInto } = leadInView(host, mounted?.scroller ?? null, vertical.value);
        if (inView) releasePlace?.();
        draw(null);
        host.remove();
        if (inView && under) {
          if (scrolledInto) scrollToStartOf(under);
          holdPlace();
        }
        pagesChanged.value++;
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

    holdPlace: (at) => holdPlace(at?.textOffset, at?.lineShift),
    placeOnScreen: () => placeOf(firstWordOffset(), firstWordShift),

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
      const tapped = lastTapped && lastTapped.isConnected && onScreen(lastTapped) && stopsAt(lastTapped, rule) ? lastTapped : null;
      if (tapped) return { span: tapped, onScreen: true };
      const first = firstVisibleWord(words.spans);
      const from = first ? positionOf(first) : 0;
      const span = stopIn(words.spans, Math.max(0, from), 1, rule);
      return span ? { span, onScreen: onScreen(span) } : null;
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
      if (!mounted || !lead?.host.isConnected) return [];
      return pressable([...(lead.host.shadowRoot?.querySelectorAll<HTMLElement>('button, a[href]') ?? [])], mounted.scroller, onScreen);
    },

    endControls(onScreen = false) {
      if (!mounted) return [];
      const { endOffer, end, scroller } = mounted;
      return pressable([...(endOffer?.row.querySelectorAll<HTMLElement>('button, a[href]') ?? []), end], scroller, onScreen);
    },

    wordBeside(from, dir, rule: StopRule = 'not-known') {
      // While marking, walked to on the page, marking only the blocks between (marking-left.ts); else marking is finished.
      const view = leftToMark?.job === markJob && markJob?.running ? mounted?.view : undefined;
      const walked = view && stepWhileMarking(leftToMark!.left, view.content, from, dir, rule, (node) => view.holds(node), () => view.putBack(PUT_BACK_CHARS));
      if (walked !== undefined) return walked ? { span: walked, onScreen: onScreen(walked) } : null;
      settle();
      const span = stopBeside(from, dir, rule);
      return span ? { span, onScreen: onScreen(span) } : null;
    },

    wordOnLine(from, dir, rule: StopRule = 'not-known') {
      settle();
      const around = partAround(from);
      if (!around) return null;
      const span = wordOnAdjacentLine(around.spans, from, dir, vertical.value, (s) => stopsAt(s, rule));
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
      else untracked(() => (farText?.bringBackAll(), holdPlace(firstWordOffset(), firstWordShift() ?? 0)));
    });
  }
  return reader;
}
