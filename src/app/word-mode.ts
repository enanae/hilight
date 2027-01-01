/**
 * Stepping with the arrows: one word is in focus and its definition is open (the
 * definition popup, or a phone's sheet), with the arrows to the next and
 * previous word. There is one way of reading (story R10): any open word has
 * the arrows. It starts from a tap, long press, right-click or Enter on a
 * word, and from Tab, which starts at the first word on screen the arrows stop at. It ends only when the
 * reader ends it: Escape, the popup's close button, or a click on the page
 * outside a word. Marking, "This is a name" and the Fix tab keep it on;
 * "Whole sentence" opens the sentence's sheet in its place.
 *
 * Two settings, kept in localStorage: whether it stops on every word or only
 * on words not known (`stopAtKnown`), and whether marking a word moves on to
 * the next (`moveAfterMark`). The keys are in popup-keys.ts.
 *
 * Next passes over known words unless `stopAtKnown` is on; Previous always
 * goes back to the word just left by Next, whatever its level, so that a word marked
 * Known by mistake can be put right where it happened (launch plan E10). After
 * a step to another line both go on from the word reached (Ane, 25 Dec 2026).
 */
import { beginChangingPanel } from './own-word-panel';
import { shownLevels } from './level-order';
import { computed, effect, signal } from '@preact/signals';
import { keptSetting, onOrOff } from '../kept-setting';
import { isVocabularySpan } from '../reader/highlighter';
import { phraseCard } from './phrase-card';
import { closePhrase, closePopup, firstPiece, openSentence, shownPhrase } from './phrase-selection';
import { KNOWN, UNKNOWN, type Level } from '../types';
import type { StopRule } from '../reader/word-stops';
import { setLevelBy, type LevelSource } from './level-source';
import { defineWord, openChunk } from './open-word';
import { chunkWordsAround, placeInChunk } from '../phrases/chunks';
import { pressedWordSpan, scrollerOf, wordPieces } from './pressed-word';
import { reader } from './book-reader';
import { addNameRun, ignoreWord, isIgnoredHere, stopIgnoring } from './corrections';
import { definitionFound, guessName } from './name-guess';
import { noteNoDefinition, pastSameNameCards } from './name-steps';
import { wordOfParticle } from './joined-particles';
import { isMostlyName } from '../text/book-names';
import { sentenceAround } from './sentence';
import type { OpenedBy } from './definition-card';
import { definition, language, showNotice } from './state';
import { keepReadingOf } from './context-word';
import { wordTab } from './panel-state';
import { undoInPopup } from './popup-undo';
import { tipDone } from './tips';
import { placeOf, spanAt } from './word-place';
import { leaveWordFillTrail } from '../phrases/outline';
import { PHONE_MAX_WIDTH } from '../screen-size';
import { canAnimate, motionMs } from '../motion';
import { glideThrough, rectAtRest } from '../glide';
import { forgetNextWords, lookUpNextWords } from './next-words-ahead';
import { createStepPace } from './step-pace';
import { widthAtMost } from './window-width';
import { bringBackFar } from '../reader/far-text';

/** Stored as 'on' when the mode also stops on known words. */
export const STOP_AT_KNOWN_KEY = 'hilight-word-mode-all-words';
/** Stored as 'on' when marking a word moves on to the next. */
export const MOVE_AFTER_MARK_KEY = 'hilight-word-mode-move-on';

/**
 * Next and Previous go into every word, Known words, names and grammar words too; off (the default), into the Unknown
 * and highlighted words only, and once at a phrase the reader has marked, which opens whole (Ane, 26 Dec: "Stop once on
 * the phrase"). With every word, the steps go word by word inside phrases too (Ane, 18 Dec).
 * M switches it, from the book or from the word panel, as does the tick in Settings.
 */
export const stopAtKnown = keptSetting(STOP_AT_KNOWN_KEY, onOrOff('off'));
/** Switch stopAtKnown (M). From the book, with no word open, a message says which way Next goes now (`say`). */
export function switchEveryWord(say: boolean): void {
  stopAtKnown.value = !stopAtKnown.value;
  if (say) showNotice(stopAtKnown.value ? 'Next and Previous now go to every word, Known words too.' : 'Next and Previous now go to Unknown and highlighted words only.');
}
/** Which words Next and Previous stop at now (word-stops.ts). */
export const stepRule = computed<StopRule>(() => (stopAtKnown.value ? 'every' : 'not-known'));
/**
 * Marking a word (a digit, a level button in the popup) moves on to the next word.
 * Off for a new reader (Ane, 27 Dec 2026: simulated readers were surprised that the panel left the word they had just
 * marked). It was on until then, and every version has stored it at its first start, so a device that used HiLight
 * before, and a backup from one, goes on as it was.
 */
export const moveAfterMark = keptSetting(MOVE_AFTER_MARK_KEY, onOrOff('off'));
/**
 * Whether a level button moves on to the next word: with "Go to the next word" on, after any level but Unknown, and
 * after Unknown on a word that was Unknown already (it is a way to pass it). The book and Settings' try-out share it.
 */
export function marksMoveOn(chosen: Level, current: Level | null, on: boolean = moveAfterMark.value): boolean {
  return on && (chosen !== UNKNOWN || current === UNKNOWN);
}

/**
 * What the popup says after a step back: the start ('first') of the chapter was reached and Previous again goes back
 * into the previous one; or the book has no earlier word. A step forward has no note: at the chapter's end the panel
 * closes and the chapter's end comes into view (finishChapter).
 */
export type WordModeNote = 'first' | 'book-start';

export const wordModeNote = signal<WordModeNote | null>(null);

/** Whether a second Previous crosses into the previous chapter, after a 'first' note. */
let crossing = false;

export function clearWordModeNote(): void {
  crossing = false;
  wordModeNote.value = null;
}

// Another word's popup, or none, ends the waiting step; a lookup arriving for the same word does not.
let shownAnchor: DOMRect | null = null;
effect(() => {
  const anchor = definition.value?.anchor ?? null;
  if (anchor === shownAnchor) return;
  shownAnchor = anchor;
  clearWordModeNote();
});
// A click anywhere but on the popup's own move buttons is another action. Not at pointerdown: the line going would
// move the sheet's top, and its buttons with it, between the press and the click.
window.addEventListener(
  'click',
  (event) => {
    if (!wordModeNote.value) return;
    const target = event.composedPath()[0];
    if (target instanceof Element && target.closest('.hl-popup-moves')) return;
    clearWordModeNote();
  },
  true,
);

/** How long after the definition shows the next words are looked up: the panel's drawing goes first. */
const NEXT_WORDS_AFTER_MS = 150;
/** How quickly the reader steps, and so how far ahead the next words are looked up (step-pace.ts). */
const pace = createStepPace();
/** The word in focus when the panel last changed: another one is a move. */
let lastFocused: HTMLElement | null = null;
// Once the word in the panel has its definition, the next words are looked up while it is read (next-words-ahead.ts):
// after it, so that they never hold up its own lookup, and once the panel is drawn. A reader pressing on faster than
// definitions come never waits for one: then the words ahead are looked up at once, as many as the pace needs.
effect(() => {
  const shown = definition.value;
  if (!shown) {
    forgetNextWords();
    if (lastFocused) reader.stepsStartAt(lastFocused);
    lastFocused = null;
    return;
  }
  const focused = focusedWord();
  if (focused !== lastFocused) {
    lastFocused = focused;
    pace.moved();
  }
  if (focused && definitionFound(shown.result ?? null) === false) noteNoDefinition(focused, language.peek());
  const quick = pace.quick();
  if (!shown.result && !quick) return;
  const lang = language.peek();
  const rule = stepRule.peek();
  const count = pace.wordsAhead();
  setTimeout(
    () => {
      const from = definition.peek() === shown ? focusedWord() : null;
      if (from) lookUpNextWords(from, lang, rule, count);
    },
    quick ? 0 : NEXT_WORDS_AFTER_MS,
  );
});

/** The level given last in this session, for Space ("the same again"). */
let lastLevel: Level | null = null;

/** The word in focus: the first piece of a word cut by markup, as the reader's word list has it. */
export function focusedWord(): HTMLElement | null {
  const span = pressedWordSpan();
  return span ? (wordPieces(span)[0] ?? span) : null;
}

/** Up to a phone's width (screen-size.ts) the popup is a sheet at the bottom (DefinitionPopup.tsx). */
const SHEET_UP_TO_WIDTH = PHONE_MAX_WIDTH;

/**
 * Start the mode from the Word by word button, Tab, Enter or the forward arrow: at the word last tapped
 * or last open in the panel if it is on screen, else at the first word on screen it stops at. Returns
 * false when the section has no such word from there on.
 */
export function startWordMode(): boolean {
  const found = reader.firstStop(stepRule.value);
  if (!found) return false;
  tipDone('word-by-word');
  open(found.span, 'reader', found.onScreen);
  return true;
}

/** Open the word last open, or the first from the screen on, so that its panel can be seen while it is changed. */
export function openPanelToChange(): void {
  const found = reader.firstStop('every');
  if (!found) return showNotice('There are no words to select here.', 'Go to a page with text, then choose Word panel in the menu again.');
  bringIntoView(found.span, found.onScreen);
  defineWord(found.span, 'arrange');
  beginChangingPanel();
}

/**
 * Open a stop: a marked phrase whole, a word by its definition. At once when it is in view, or on a phone (the sheet
 * scrolls it into view); else scrolled to first. `onScreen`: whether any part of the word the reader starts from shows.
 * That is enough for that word; a step also scrolls to a word that the screen's edge cuts (Ane, 27 Dec 2026: Next word went
 * to a line behind the footline, and the page stayed).
 */
function open(span: HTMLElement, openedBy: OpenedBy, onScreen = false): void {
  bringIntoView(span, onScreen);
  openStop(span, openedBy);
}

function bringIntoView(span: HTMLElement, onScreen: boolean): void {
  const sheetScrolls = widthAtMost(SHEET_UP_TO_WIDTH) && reader.vertical?.value !== true;
  if (!sheetScrolls && !onScreen && !isWhollyOnScreen(span)) scrollTo(span);
}

function openStop(span: HTMLElement, openedBy: OpenedBy): void {
  if (stepRule.value !== 'every' && openChunk(span)) return;
  defineWord(wordOfParticle(span, language.value) ?? span, openedBy);
}

/**
 * Where a step starts from: the word in focus; on a phrase's sheet, the word it was opened from (Show the whole phrase,
 * or a word of a saved phrase), else the end of the phrase that the step leaves by. Back from a marked phrase, its
 * first word: the phrase is one stop, and from a word further on Previous would open the same phrase again.
 */
function stepFrom(dir: 1 | -1): HTMLElement | null {
  const word = definition.value ? focusedWord() : null;
  if (word) return word;
  if (!onPhraseSheet()) return null;
  const shown = shownPhrase()!;
  const openedFrom = shown.shownFrom ?? shown.pressed;
  const oneStop = stepRule.value !== 'every' && shown.savedId !== undefined;
  if (oneStop && dir === -1 && openedFrom) return chunkWordsAround(openedFrom)?.words[0] ?? shown.words[0] ?? null;
  if (openedFrom?.isConnected) return firstPiece(openedFrom);
  return (dir === 1 ? shown.words.at(-1) : shown.words[0]) ?? null;
}

/** Whether a phrase of the page is shown in its sheet (a chunk the mode stopped on, a phrase chosen, a sentence): Previous and Next step from its ends. */
export const onPhraseSheet = (): boolean => {
  const shown = shownPhrase();
  return shown !== null && !shown.saved && shown.words.length > 0 && shown.words[0]!.isConnected;
};

/**
 * The last step from line to line: the word it reached, and the word whose place along the line the steps aim at, which
 * is the one they began at. While the reader goes on from line to line, ↓ and then ↑ come back to that word, as the
 * cursor does in a text. A step along the text ends it, and so does a word opened another way: it is not the one reached.
 */
let lineStep: { reached: HTMLElement; column: HTMLElement } | null = null;

/**
 * The next (1) or previous (-1) word along the text. Past the chapter's last word the panel closes and the chapter's
 * end comes into view (Ane, 10 Dec: Next went straight on into the next chapter, past its end). At the chapter's
 * start the popup says so, and a second Previous goes back into the previous chapter. Previous first walks back the
 * steps that led here.
 */
export function stepWord(dir: 1 | -1): void {
  lineStep = null;
  if (dir === -1 && goBackToWordJustLeft()) return;
  step(dir, (from) => {
    const found = wordAfterCard(from, dir);
    if (found && dir === 1) rememberStep(from, found);
    return found;
  });
}

/** The stop beside a word, past the particles that are shown as part of the word before them (joined-particles.ts). */
function stopBeside(from: HTMLElement, dir: 1 | -1, rule: StopRule): HTMLElement | null {
  let found = reader.wordBeside(from, dir, rule);
  while (found && wordOfParticle(found, language.value)) found = reader.wordBeside(found, dir, rule);
  return found;
}

/** The word a step along the text reaches from `from`, past the other words of a guessed name with the same card. */
function wordAfterCard(from: HTMLElement, dir: 1 | -1): HTMLElement | null {
  const popup = definition.value;
  const printed = popup?.context?.printed;
  const guessed = printed !== undefined && definitionFound(popup?.result ?? null) === false && !isIgnoredHere(language.value, printed, popup!.word);
  return stopBeside(guessed ? pastSameNameCards(from, dir, language.value) : from, dir, stepRule.value);
}

/** A forward step: the stop it left and the stop it reached, each by its first word. */
interface Step {
  from: HTMLElement;
  to: HTMLElement;
}

/** The forward steps that led to the stop in focus, latest last. */
const trail: Step[] = [];
/** Enough steps back for a long session; the oldest are let go. */
const TRAIL_LIMIT = 500;

// Steps taken under another rule are not walked back: once M had switched which words Next and Previous go to,
// Previous went back through the words the steps before had passed, as the other rule took them (Ane, 18 Dec: "the m
// button isn't working correctly ... when going both back and forth").
effect(() => {
  void stepRule.value;
  trail.length = 0;
});

function rememberStep(from: HTMLElement, to: HTMLElement): void {
  trail.push({ from: firstPiece(from), to: firstPiece(to) });
  if (trail.length > TRAIL_LIMIT) trail.shift();
}

/** The words of the stop in focus: the word whose definition is open, or the words of the phrase shown. */
function wordsInFocus(): HTMLElement[] {
  const word = definition.value ? focusedWord() : null;
  if (word) return [word];
  return onPhraseSheet() ? shownPhrase()!.words : [];
}

/**
 * The word left by the step that reached the stop in focus, taken off the
 * trail. None when the stop was reached another way (a tap, a new start), or
 * the word is no longer on the page: the trail is then forgotten.
 */
function takeWordJustLeft(): HTMLElement | null {
  const last = trail.at(-1);
  if (!last || !wordsInFocus().includes(last.to) || !last.from.isConnected) {
    trail.length = 0;
    return null;
  }
  trail.pop();
  return last.from;
}

/**
 * The word a step would reach, by its text, for the step buttons in vertical text (story VR3: "˄ 朝", "毎日 ˅"):
 * back first along the trail, as Previous goes. Null when there is none on this chapter's page.
 */
export function wordAStepReaches(dir: 1 | -1): string | null {
  const from = stepFrom(dir);
  if (!from) return null;
  const last = trail.at(-1);
  const justLeft = dir === -1 && last && wordsInFocus().includes(last.to) && last.from.isConnected ? last.from : null;
  const span = justLeft ?? wordAfterCard(from, dir);
  return span ? wordText(span) : null;
}

/** A word's whole text, also when markup cuts it into pieces. */
function wordText(span: HTMLElement): string {
  return wordPieces(span)
    .map((piece) => piece.textContent ?? '')
    .join('');
}

/** Previous, along the trail: back to the word just left, whatever its level. Returns false when there is none to go back to. */
function goBackToWordJustLeft(): boolean {
  const word = takeWordJustLeft();
  if (!word) return false;
  clearWordModeNote();
  open(word, 'step');
  return true;
}

/** Whether no part of a word is cut by the edges of its scroller's visible area once the page rests, give or take a pixel of rounding. */
function isWhollyOnScreen(span: HTMLElement): boolean {
  const box = scrollerOf(span)?.getBoundingClientRect();
  const rect = rectAtRest(span);
  return !box || (rect.top >= box.top - 1 && rect.bottom <= box.bottom + 1 && rect.left >= box.left - 1 && rect.right <= box.right + 1);
}

/**
 * The word on the next (1) or previous (-1) line nearest below or above; in vertical text the next column is to the
 * left. Previous then goes to the word before the one reached, not back to the line the reader left (Ane, 25 Dec 2026).
 */
export function stepLine(dir: 1 | -1): void {
  trail.length = 0;
  step(dir, (from) => {
    const column = lineStep?.reached === from && lineStep.column.isConnected ? lineStep.column : from;
    const found = reader.wordOnLine(from, dir, stepRule.value, column);
    if (found) lineStep = { reached: firstPiece(found), column };
    return found;
  });
}

/** Go on from the stop in focus to the one `find` reaches from it, or to the chapter's start or end when there is none. */
function step(dir: 1 | -1, find: (from: HTMLElement) => HTMLElement | null, openedBy: OpenedBy = 'step'): void {
  const from = stepFrom(dir);
  if (!from) return;
  if (crossing && dir === -1) {
    clearWordModeNote();
    void crossBack(from);
    return;
  }
  clearWordModeNote();
  const found = find(from);
  if (found) {
    tipDone('word-by-word');
    open(found, openedBy);
    return;
  }
  // A step down from the last line, or up from the first, with words still after or before it on that line goes nowhere.
  if (wordAfterCard(from, dir)) return;
  if (dir === 1) {
    finishChapter(from);
    return;
  }
  crossing = true;
  wordModeNote.value = 'first';
}

/**
 * Past the chapter's last word (or a tale's, in a file of several): the panel closes, and the page scrolls on to the
 * end that follows, which is part of the page, so the reader lands on it instead of stepping past it. The button just
 * pressed goes with the panel, so nothing is left to press again in its place (style guide 2.1).
 */
function finishChapter(from: HTMLElement): void {
  closePopup();
  reader.scrollToEndAfter(from);
}

/** Back into the previous chapter, after the press that said its start was reached. */
async function crossBack(from: HTMLElement): Promise<void> {
  const section = reader.sectionIndex.value;
  const found = await reader.crossFrom(from, -1, stepRule.value);
  if (!found) {
    // The popup's word is still on the page when the book has no earlier section; if it is not, the mode ends.
    if ((definition.value || onPhraseSheet()) && from.isConnected) wordModeNote.value = 'book-start';
    else definition.value = null;
    return;
  }
  if (reader.sectionIndex.value !== section || found.label) showNotice(found.label ? `Moved to “${found.label}”.` : 'Moved to the previous chapter.');
  open(found.span, 'step');
}

/**
 * Mark the word in focus with the level at place `place` (1 for the first) of
 * the reader's levels. It stays on the word, unless `move` or the "move on
 * after marking" setting says to go on to the next word; Unknown, which puts
 * a word back as it was, always stays. A name or a grammar word has no level:
 * the key does nothing.
 */
export function markFocused(place: number, move = false): void {
  const level = shownLevels.value[place - 1];
  if (level) markWith(level.id, (move || moveAfterMark.value) && level.id !== UNKNOWN, 'key');
}

/** Give the word or the phrase in focus the level given last again, and move on. */
export function repeatLastLevel(): void {
  if (lastLevel !== null && focusedWord()) {
    markWith(lastLevel, true, 'key');
    return;
  }
  const giveLevel = phraseCard.current?.giveLevel;
  if (lastLevel !== null && giveLevel) giveLevel(lastLevel, true);
  else stepWord(1);
}

/** A level given to a phrase (PhraseSheet.tsx) is the one given last too. */
export function rememberLevel(level: Level): void {
  lastLevel = level;
}

/**
 * Set the focused word's level (also the popup's level buttons); `move`: then the next word, at once (Ane, 3 Dec: a
 * pause to show the mark reads as lag); `source`: a popup button or a key (level-source.ts).
 */
export function markWith(level: Level, move: boolean, source: LevelSource): void {
  const word = focusedWord();
  if (!word || !isVocabularySpan(word)) return;
  lastLevel = level;
  // No message follows (Ane, 9 Dec): the word's mark shows the level, and the page's live region says it (level-source.ts).
  void setLevelBy(source, word, level, () => reader.setLevel(word, level));
  if (move) stepAfterMark(word, level);
}

/**
 * The strike of a word just marked (style guide 2.13): down 5 px in the first quarter of --dur-knock, then back, each
 * part easing out, as a typebar strikes the paper and springs back. Moved with `top`: a transform does not move an
 * inline word, and inline-block would change where the line breaks.
 */
const KNOCK_FRAMES: Keyframe[] = [
  { top: '0px', easing: 'ease-out' },
  { top: '5px', offset: 0.25, easing: 'ease-out' },
  { top: '0px' },
];
/** --dur-knock, read once: reading a token lays out the page's style, which a press must not wait on. */
let knockMs: number | null = null;
/** The strike under way on each word, so that a word marked again starts its strike over. */
const strikes = new WeakMap<HTMLElement, Animation>();

/**
 * The word just marked is struck down and springs back as the panel moves on, and the fill of the word in focus leaves a fading
 * copy on it (motion round 1 done wide, 9 Dec: study B, "Typewriter knock and afterimage", where today's settling wash
 * came seventh of eight), so the reader feels the mark land and sees which word took it. Neither is waited on.
 *
 * Started from code, beside the mark's own stroke (book-words.css, .hl-word-drawn), so that the two run together from
 * the same frame: as two CSS animations on one word, the stroke took the knock's place, and the knock only started
 * once the stroke ended and was then cut off half-way by a timer (thread "Smooth the word-marking animation", 10 Dec).
 * It ends on its own; nothing restarts it by reading the book's layout, which lays out the whole chapter.
 */
function knock(span: HTMLElement): void {
  leaveWordFillTrail();
  if (!canAnimate(span)) return;
  strikes.get(span)?.cancel();
  knockMs ??= motionMs('--dur-knock');
  // Lets the word move (book-words.css): an inline word moves only when positioned.
  span.classList.add('hl-word-knock');
  const strike = span.animate(KNOCK_FRAMES, { duration: knockMs });
  strikes.set(span, strike);
  const ended = () => {
    if (strikes.get(span) !== strike) return;
    strikes.delete(span);
    span.classList.remove('hl-word-knock');
  };
  strike.finished.then(ended, ended);
}

/**
 * The step after a mark, taken before the level is stored: a later copy of a word just marked Known still wears its
 * old level then, so it is passed over here, as Next will pass it over once the level shows.
 */
function stepAfterMark(marked: HTMLElement, level: Level): void {
  knock(marked);
  const rule = stepRule.value;
  const passOver = (span: HTMLElement) => level === KNOWN && rule !== 'every' && span.dataset.word === marked.dataset.word && !placeInChunk(span);
  step(1, (from) => {
    let found = stopBeside(from, 1, rule);
    while (found && passOver(found)) found = stopBeside(found, 1, rule);
    if (found) rememberStep(from, found);
    return found;
  }, 'move-on');
}

/**
 * Apply a correction to the word in focus (the Fix tab, "This is a
 * name"), which splits the chapter's words anew, and keep the mode on: on the
 * same place in the text, or, with `next`, on the next word after it.
 */
export function keepWordAfter(change: () => void, then: 'same' | 'next' = 'same'): void {
  // The undo it raises shows in the popup that opens after it, and keeps that popup on its word too.
  undoInPopup(
    () => reopenAfter(change, then),
    (undo) => async () => keepWordAfter(() => void undo()),
  );
}

function reopenAfter(change: () => void, then: 'same' | 'next'): void {
  const word = focusedWord();
  const place = word ? placeOf(word) : null;
  change();
  if (place) reader.finishMarking(spanAt(place));
  const span = place ? spanAt(place) : null;
  if (!span) {
    definition.value = null;
    return;
  }
  if (then === 'same') {
    defineWord(span);
    return;
  }
  const found = stopBeside(span, 1, stepRule.value);
  if (found) {
    rememberStep(span, found);
    open(found, 'move-on');
  }
  // The last word of the chapter was a name: the chapter is over.
  else finishChapter(span);
}

/**
 * "This is a name" for the word in focus (also its key): the word is set
 * aside as a name and the mode moves to the next word, since a name has
 * nothing more to mark. On a word that is a name already, the name is undone
 * and the mode stays on it.
 */
export function toggleName(): void {
  const popup = definition.value;
  const context = popup?.context;
  if (!popup || !context) {
    // A phrase's card: the phrase is the name (NM4, NM6), where its Ignore is offered.
    if (shownPhrase()) phraseCard.current?.ignore?.();
    return;
  }
  const lang = language.value;
  if (isIgnoredHere(lang, context.printed, popup.word)) {
    keepWordAfter(() => stopIgnoring(lang, context.printed, popup.word));
    return;
  }
  // The whole name the line offers, when it guesses one of several words (NM3, NM6).
  const span = pressedWordSpan();
  const guess = guessName(span, lang, definitionFound(popup.result ?? null));
  if (guess?.kind === 'run') {
    nameWholeRun(guess.text);
    return;
  }
  // The first word of a sentence has a capital either way: the rest of the book tells whether it is a name there.
  const looksLikeAName = guess !== null || isMostlyName(lang, context.printed);
  ignoreAndGoOn(() => {
    // Read as "quemar" in this sentence, "quema" is ignored as that word, as a level would be given to it.
    if (!looksLikeAName) keepReadingOf(lang, span);
    ignoreWord(lang, context.printed, popup.word, looksLikeAName);
  });
}

/**
 * Ignore the word in focus with `change`, then open the next word on its first tab: the Fix tab Ignore was pressed
 * in has nothing to fix on the next word (R18). No message and no Undo (Ane, 10 Dec): the word's underline goes, the
 * panel moves on, and Vocabulary's "Ignored words" (in ⋯) puts it back.
 */
function ignoreAndGoOn(change: () => unknown): void {
  if (wordTab.value === 'fix') wordTab.value = 'here';
  keepWordAfter(change, 'next');
}

/** "Ignore all of it": the words printed as `text` around the word in focus become one name, then the word after it opens (NM3). */
export function nameWholeRun(text: string): void {
  ignoreAndGoOn(() => addNameRun(language.value, text, { quiet: true }));
}

/**
 * Name on a phrase's line (NM4): the phrase becomes one word that is a name, and is not saved as a phrase. The sheet
 * closes, and the word after the phrase opens; as for a word, no message or Undo (Ane, 10 Dec).
 */
export function namePhrase(): void {
  const shown = shownPhrase();
  const last = shown?.words.at(-1);
  if (!shown || !last) return;
  const place = placeOf(last);
  closePhrase();
  addNameRun(language.value, shown.text, { quiet: true });
  reader.finishMarking();
  const span = place ? spanAt(place) : null;
  if (!span) return;
  const found = stopBeside(span, 1, stepRule.value);
  if (found) open(found, 'move-on');
  else defineWord(span);
}

/**
 * "Whole sentence" (also S): the sentence around the word or phrase in focus, opened as
 * a phrase in the phrase's sheet, which translates it. All of it, however
 * long, with its punctuation and quotes; a sentence of one word too.
 */
export function takeSentence(): void {
  const word = wordsInFocus()[0];
  // On a whole sentence's own card there is no more to take.
  if (!word || (onPhraseSheet() && shownPhrase()?.sentence)) return;
  const sentence = sentenceAround(word, language.value);
  if (sentence) openSentence(sentence.spans, sentence.text);
}

/**
 * A word out of view: the page glides to it (glide.ts) as it opens in place of the one shown, which stays open
 * (story R9: the panel never closes and reopens). Its line comes to the middle of the screen, with the text before and
 * after it in view: scrolled by the least, it stood on the last line, and every new line moved the page again. Columns
 * of vertical text move by the least that shows the word.
 */
function scrollTo(span: HTMLElement): void {
  // A word in a far paragraph of a long chapter has no box until its paragraph is back (far-text.ts).
  bringBackFar(span);
  const toWord = () => span.scrollIntoView?.({ block: reader.vertical?.value === true ? 'nearest' : 'center', inline: 'nearest', behavior: 'auto' });
  const scroller = scrollerOf(span);
  if (scroller) glideThrough(scroller, toWord);
}
