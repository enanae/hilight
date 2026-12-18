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
 * goes back to the word just left, whatever its level, so that a word marked
 * Known by mistake can be put right where it happened (launch plan E10).
 */
import { shownLevels } from './level-order';
import { computed, effect, signal } from '@preact/signals';
import { isVocabularySpan } from '../reader/highlighter';
import { closePhrase, closePopup, firstPiece, openSentence, shownPhrase } from '../phrases/selection';
import { chunkWordsAround } from '../phrases/chunks';
import { KNOWN, UNKNOWN, type Level } from '../types';
import type { StopRule } from '../reader/word-stops';
import { movedBy, setLevelBy, type LevelSource } from './level-source';
import { defineWord, forgetMoveOn, nextOpenMovesOn, nextOpenSteps, openChunk, pressedWordSpan, reader, scrollerOf, wordPieces } from './actions';
import { addName, addNameRun, removeName, storedName } from './corrections';
import { definitionFound, guessName } from './name-guess';
import { isNotForMe, setNotForMe } from '../vocab/not-for-me';
import { sentenceAround } from './sentence';
import { definition, language, showNotice, showUndo } from './state';
import { wordTab } from './panel-state';
import { undoInPopup } from './popup-undo';
import { readStored, writeStored } from '../storage';
import { tipDone } from './tips';
import { placeOf, spanAt } from './word-place';
import { leaveWordFillTrail } from '../phrases/outline';
import { PHONE_MAX_WIDTH } from '../screen-size';
import { canAnimate, motionMs } from '../motion';
import { forgetNextWords, lookUpNextWords } from './next-words-ahead';

/** Stored as 'on' when the mode also stops on known words. */
export const STOP_AT_KNOWN_KEY = 'hilight-word-mode-all-words';
/** Stored as 'on' when Next and Previous stop only at the highlighted words. */
export const HIGHLIGHTED_ONLY_KEY = 'hilight-word-mode-highlighted-only';
/** Stored as 'on' when marking a word moves on to the next. */
export const MOVE_AFTER_MARK_KEY = 'hilight-word-mode-move-on';

/** The mode stops on every word, known ones too; off: only on words not known. */
export const stopAtKnown = signal(readStored(STOP_AT_KNOWN_KEY) === 'on');
/**
 * Next and Previous stop only at the highlighted words, those at one of the reader's levels between Unknown and Known
 * (Ane, 17 Dec: a key "changing the setting from every word to only highlighted words when you press next and
 * previous, kind of like giving it the VIM feeling"). M switches it, from the book or from the word panel; the step
 * buttons wear the highlight while it is on (PanelControls.tsx), so the reader sees which way Next goes.
 */
export const highlightedOnly = signal(readStored(HIGHLIGHTED_ONLY_KEY) === 'on');
/**
 * Switch highlightedOnly. From the book, with no word open, a message says which way Next goes now (`say`); in the word
 * panel the step buttons show it.
 */
export function switchHighlightedOnly(say: boolean): void {
  highlightedOnly.value = !highlightedOnly.value;
  if (say) showNotice(highlightedOnly.value ? 'Next and Previous now go to highlighted words only.' : 'Next and Previous now go to every word again.');
}
/** Which words Next and Previous stop at now (word-stops.ts). */
export const stepRule = computed<StopRule>(() => (highlightedOnly.value ? 'highlighted' : stopAtKnown.value ? 'every' : 'not-known'));
/**
 * Marking a word (a digit, a level button in the popup) moves on to the next word.
 * On for a new reader (launch plan A5); a reader who has used the app has 'off' or 'on' stored and keeps it.
 */
export const moveAfterMark = signal(readStored(MOVE_AFTER_MARK_KEY) !== 'off');
/**
 * Whether a level button moves on to the next word: with "Go to the next word" on, after any level but Unknown, and
 * after Unknown on a word that was Unknown already (it is a way to pass it). The book and Settings' try-out share it.
 */
export function marksMoveOn(chosen: Level, current: Level | null, on: boolean = moveAfterMark.value): boolean {
  return on && (chosen !== UNKNOWN || current === UNKNOWN);
}
effect(() => void writeStored(STOP_AT_KNOWN_KEY, stopAtKnown.value ? 'on' : 'off'));
effect(() => void writeStored(HIGHLIGHTED_ONLY_KEY, highlightedOnly.value ? 'on' : 'off'));
effect(() => void writeStored(MOVE_AFTER_MARK_KEY, moveAfterMark.value ? 'on' : 'off'));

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
// Once the word in the panel has its definition, the next words are looked up while it is read (next-words-ahead.ts):
// after it, so that they never hold up its own lookup, and once the panel is drawn.
effect(() => {
  const shown = definition.value;
  if (!shown) {
    forgetNextWords();
    return;
  }
  if (!shown.result) return;
  const lang = language.peek();
  const rule = stepRule.peek();
  setTimeout(() => {
    const from = definition.peek() === shown ? focusedWord() : null;
    if (from) lookUpNextWords(from, lang, rule);
  }, NEXT_WORDS_AFTER_MS);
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
 * Start the mode from the Word by word button, Tab or Enter: at the word last tapped
 * if it is on screen, else at the first word on screen it stops at. Returns
 * false when the section has no such word from there on.
 */
export function startWordMode(): boolean {
  const found = reader.firstStop(stepRule.value);
  if (!found) return false;
  tipDone('word-by-word');
  open(found.span, found.onScreen);
  return true;
}

/**
 * Open a word's definition, or the sheet of the saved phrase drawn around it
 * (a chunk is one stop): at once when it is on screen, or on a phone (the
 * sheet scrolls it into view); else scrolled to first.
 */
function open(span: HTMLElement, onScreen: boolean): void {
  if (onScreen || (window.innerWidth <= SHEET_UP_TO_WIDTH && reader.vertical?.value !== true)) openStop(span);
  else goTo(span);
}

function openStop(span: HTMLElement): void {
  if (openChunk(span, true)) forgetMoveOn();
  else defineWord(span);
}

/**
 * Where a step starts from: the word in focus, or the end of the phrase shown that the step leaves by. A saved phrase
 * drawn on the page (a chunk) is left by the end it was entered by, so that the step goes on to the words between its
 * own words (Ane, 17 Dec: Next on 一邊……一邊 jumped past 閒逛, the word in its gap); its own words are passed over
 * (enteredBy).
 */
function stepFrom(dir: 1 | -1, alongTheText = true): HTMLElement | null {
  const word = definition.value ? focusedWord() : null;
  if (word) return word;
  if (!onPhraseSheet()) return null;
  const shown = shownPhrase()!;
  const chunk = alongTheText && shown.savedId !== undefined && shown.words[0] ? chunkWordsAround(shown.words[0]) : null;
  if (chunk) return (dir === 1 ? chunk.words[0] : chunk.words.at(-1)) ?? null;
  return (dir === 1 ? shown.words.at(-1) : shown.words[0]) ?? null;
}

/**
 * Whether a step in direction `dir` stops at a word: not at a saved phrase's own word other than the one a step in
 * that direction enters it by (its first going forward, its last going back), so that a phrase is one stop and the
 * words in its gaps are stops of their own.
 */
function enteredBy(span: HTMLElement, dir: 1 | -1): boolean {
  const chunk = chunkWordsAround(span);
  if (!chunk) return true;
  return firstPiece(span) === (dir === 1 ? chunk.words[0] : chunk.words.at(-1));
}

/** `found`, or the first stop after it that is not one of `words`. */
function stopPast(words: readonly HTMLElement[], found: { span: HTMLElement; onScreen: boolean } | null, find: (from: HTMLElement) => { span: HTMLElement; onScreen: boolean } | null): { span: HTMLElement; onScreen: boolean } | null {
  while (found && words.includes(firstPiece(found.span))) found = find(found.span);
  return found;
}

/** The stop a step reaches from `from` with `find`, past the saved phrases' own words that are no way in. */
function stopFound(from: HTMLElement, dir: 1 | -1, find: (from: HTMLElement) => { span: HTMLElement; onScreen: boolean } | null): { span: HTMLElement; onScreen: boolean } | null {
  let found = find(from);
  while (found && !enteredBy(found.span, dir)) found = find(found.span);
  return found;
}

/** Whether a phrase of the page is shown in its sheet (a chunk the mode stopped on, a phrase chosen, a sentence): Previous and Next step from its ends. */
export const onPhraseSheet = (): boolean => {
  const shown = shownPhrase();
  return shown !== null && !shown.saved && shown.words.length > 0 && shown.words[0]!.isConnected;
};

/**
 * The next (1) or previous (-1) word along the text. Past the chapter's last word the panel closes and the chapter's
 * end comes into view (Ane, 10 Dec: Next went straight on into the next chapter, past its end). At the chapter's
 * start the popup says so, and a second Previous goes back into the previous chapter. Previous first walks back the
 * steps that led here.
 */
export function stepWord(dir: 1 | -1): void {
  if (dir === -1 && goBackToWordJustLeft()) return;
  step(dir, (from) => reader.wordBeside(from, dir, stepRule.value));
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

// Steps taken under another rule are not walked back: once M has switched Next and Previous to highlighted words only,
// Previous went back through every word the steps before had passed (Ane, 18 Dec: "the m button isn't working
// correctly ... when going both back and forth").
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
  const span = justLeft ?? stopFound(from, dir, (word) => reader.wordBeside(word, dir, stepRule.value))?.span ?? null;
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
  stepTo(word, isOnScreen(word));
  return true;
}

/** Whether a word is inside its scroller's visible area. */
function isOnScreen(span: HTMLElement): boolean {
  const box = scrollerOf(span)?.getBoundingClientRect();
  const rect = span.getBoundingClientRect();
  return !box || (rect.bottom > box.top && rect.top < box.bottom && rect.right > box.left && rect.left < box.right);
}

/** The nearest word on the next (1) or previous (-1) line; in vertical text the next column is to the left. */
export function stepLine(dir: 1 | -1): void {
  // A line step may land on any word of a saved phrase, which then opens: only its neighbours in that phrase are passed.
  step(dir, (from) => reader.wordOnLine(from, dir, stepRule.value), false);
}

/** Open the stop a step reached. */
function stepTo(span: HTMLElement, onScreen: boolean): void {
  movedBy('step');
  nextOpenSteps();
  open(span, onScreen);
}

function step(dir: 1 | -1, find: (from: HTMLElement) => { span: HTMLElement; onScreen: boolean } | null, alongTheText = true): void {
  const from = stepFrom(dir, alongTheText);
  if (!from) return;
  if (crossing && dir === -1) {
    clearWordModeNote();
    void crossBack(from);
    return;
  }
  clearWordModeNote();
  // A word in focus inside a chunk (opened on its own from the chunk's sheet): its neighbours in the chunk are passed
  // over; along the text, so are a chunk's own words after a word in its gap.
  const around = definition.value ? chunkWordsAround(from) : null;
  const found = alongTheText ? stopFound(from, dir, find) : stopPast(around?.words ?? [], find(from), find);
  if (found) {
    if (dir === 1) rememberStep(from, found.span);
    tipDone('word-by-word');
    stepTo(found.span, found.onScreen);
    return;
  }
  if (dir === 1) {
    // A step down from the last line with words still after it on that line goes nowhere; past the last word, the end.
    if (!reader.wordBeside(from, 1, stepRule.value)) finishChapter(from);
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
  stepTo(found.span, isOnScreen(found.span));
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

/** Give the focused word the level given last again, and move on. */
export function repeatLastLevel(): void {
  if (lastLevel === null) {
    stepWord(1);
    return;
  }
  markWith(lastLevel, true, 'key');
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
  void setLevelBy(source, word, () => reader.setLevel(word, level));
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
  const passOver = (span: HTMLElement) => level === KNOWN && rule !== 'every' && span.dataset.word === marked.dataset.word;
  nextOpenMovesOn();
  step(1, (from) => {
    let found = reader.wordBeside(from, 1, rule);
    while (found && passOver(found.span)) found = reader.wordBeside(found.span, 1, rule);
    return found;
  });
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
  if (place) reader.finishMarking();
  const span = place ? spanAt(place) : null;
  if (!span) {
    definition.value = null;
    return;
  }
  if (then === 'same') {
    defineWord(span);
    return;
  }
  const found = reader.wordBeside(span, 1, stepRule.value);
  if (found) {
    rememberStep(span, found.span);
    nextOpenMovesOn();
    open(found.span, found.onScreen);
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
    // A phrase's sheet: the phrase is the name (NM4, NM6).
    if (shownPhrase()) namePhrase();
    return;
  }
  const lang = language.value;
  if (storedName(lang, context.printed, popup.word) !== null) {
    keepWordAfter(() => removeName(lang, context.printed, popup.word));
    return;
  }
  // A word ignored from the sorting pile or the Fix tab (once "Not for me") is taken back the same way.
  if (isNotForMe(lang, popup.word)) {
    keepWordAfter(() => stopIgnoring(lang, popup.word, context.printed));
    return;
  }
  // The whole name the line offers, when it guesses one of several words (NM3, NM6).
  const guess = guessName(pressedWordSpan(), lang, definitionFound(popup.result ?? null));
  if (guess?.kind === 'run') {
    nameWholeRun(guess.text);
    return;
  }
  ignoreAndGoOn(() => addName(lang, context.printed, popup.word, { quiet: true }));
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

/** Take back a word ignored by its key (the sorting pile's way), with the undo in the panel: "rosa: Not ignored". */
function stopIgnoring(language: string, key: string, printed: string): void {
  setNotForMe(language, [key], false);
  showUndo(`${printed.trim()} is no longer ignored`, async () => setNotForMe(language, [key], true));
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
  const found = reader.wordBeside(span, 1, stepRule.value);
  if (found) {
    nextOpenMovesOn();
    open(found.span, found.onScreen);
  } else defineWord(span);
}

/**
 * "Whole sentence" (also S): the sentence around the word in focus, opened as
 * a phrase in the phrase's sheet, which translates it. All of it, however
 * long, with its punctuation and quotes; a sentence of one word too.
 */
export function takeSentence(): void {
  const word = focusedWord();
  if (!word) return;
  const sentence = sentenceAround(word, language.value);
  if (sentence) openSentence(sentence.spans, sentence.text);
}

/**
 * A word off screen: the page scrolls it into view by the least amount, at once, and its definition opens
 * in place of the one shown, which stays open (story R9: the panel never closes and reopens, and the text
 * moves only as far as it must).
 */
function goTo(span: HTMLElement): void {
  if (!span.isConnected) return;
  span.scrollIntoView?.({ block: 'nearest', inline: 'nearest', behavior: 'auto' });
  openStop(span);
}
