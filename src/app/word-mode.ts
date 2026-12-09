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
import { effect, signal } from '@preact/signals';
import { isVocabularySpan } from '../reader/highlighter';
import { closePhrase, firstPiece, openSentence, shownPhrase } from '../phrases/selection';
import { chunkWordsAround } from '../phrases/chunks';
import { KNOWN, UNKNOWN, type Level } from '../types';
import { movedBy, setLevelBy, type LevelSource } from './level-source';
import { defineWord, forgetMoveOn, nextOpenMovesOn, openChunk, pressedWordSpan, reader, scrollerOf, wordPieces } from './actions';
import { addName, addNameRun, joinWords, removeName, storedName } from './corrections';
import { definitionFound, guessName } from './name-guess';
import { isNotForMe, setNotForMe } from '../vocab/not-for-me';
import { sentenceAround } from './sentence';
import { definition, language, levels, showNotice, showUndo } from './state';
import { clearHeaderNote, keepSheetSizeOnce, showHeaderNote, wordTab } from './panel-state';
import { levelOf } from '../levels/config';
import { putBack, vocabulary } from '../vocab/vocabulary';
import { undoInPopup } from './popup-undo';
import { readStored, writeStored } from '../storage';
import { tipDone } from './tips';
import { placeOf, spanAt } from './word-place';
import { leaveWordFillTrail } from '../phrases/outline';
import { PHONE_MAX_WIDTH } from '../screen-size';

/** Stored as 'on' when the mode also stops on known words. */
export const STOP_AT_KNOWN_KEY = 'hilight-word-mode-all-words';
/** Stored as 'on' when marking a word moves on to the next. */
export const MOVE_AFTER_MARK_KEY = 'hilight-word-mode-move-on';

/** The mode stops on every word, known ones too; off: only on words not known. */
export const stopAtKnown = signal(readStored(STOP_AT_KNOWN_KEY) === 'on');
/**
 * Marking a word (a digit, a level button in the popup) moves on to the next word.
 * On for a new reader (launch plan A5); a reader who has used the app has 'off' or 'on' stored and keeps it.
 */
export const moveAfterMark = signal(readStored(MOVE_AFTER_MARK_KEY) !== 'off');
effect(() => void writeStored(STOP_AT_KNOWN_KEY, stopAtKnown.value ? 'on' : 'off'));
effect(() => void writeStored(MOVE_AFTER_MARK_KEY, moveAfterMark.value ? 'on' : 'off'));

/**
 * What the popup says after a step: the end ('last') or start ('first') of the
 * chapter was reached and the same direction again goes on into the next or
 * previous one; or the book has no further word that way.
 */
export type WordModeNote = 'last' | 'first' | 'book-end' | 'book-start';

export const wordModeNote = signal<WordModeNote | null>(null);

/** The direction a second press crosses the chapter's edge in, after a 'last' / 'first' note. */
let crossing: 1 | -1 | null = null;

export function clearWordModeNote(): void {
  crossing = null;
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
  const found = reader.firstStop(stopAtKnown.value);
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

/** Where a step starts from: the word in focus, or the end of the phrase shown (a chunk the mode stopped on, or any phrase on the page) that the step leaves by. */
function stepFrom(dir: 1 | -1): HTMLElement | null {
  const word = definition.value ? focusedWord() : null;
  if (word) return word;
  if (!onPhraseSheet()) return null;
  const shown = shownPhrase()!;
  return (dir === 1 ? shown.words.at(-1) : shown.words[0]) ?? null;
}

/** Whether a phrase of the page is shown in its sheet (a chunk the mode stopped on, a phrase chosen, a sentence): Previous and Next step from its ends. */
export const onPhraseSheet = (): boolean => {
  const shown = shownPhrase();
  return shown !== null && !shown.saved && shown.words.length > 0 && shown.words[0]!.isConnected;
};

/**
 * The next (1) or previous (-1) word along the text; at the chapter's edge the
 * popup says so, and a second press goes on. Previous first walks back the
 * steps that led here.
 */
export function stepWord(dir: 1 | -1): void {
  if (dir === -1 && goBackToWordJustLeft()) return;
  step(dir, (from) => reader.wordBeside(from, dir, stopAtKnown.value));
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
  const span = justLeft ?? reader.wordBeside(from, dir, stopAtKnown.value)?.span ?? null;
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
  step(dir, (from) => reader.wordOnLine(from, dir, stopAtKnown.value));
}

/** Open the stop a step reached: the sheet keeps the height the reader gave it (keepSheetSizeOnce). */
function stepTo(span: HTMLElement, onScreen: boolean): void {
  movedBy('step');
  keepSheetSizeOnce.next = true;
  open(span, onScreen);
}

function step(dir: 1 | -1, find: (from: HTMLElement) => { span: HTMLElement; onScreen: boolean } | null): void {
  const from = stepFrom(dir);
  if (!from) return;
  if (crossing === dir) {
    clearWordModeNote();
    void cross(from, dir);
    return;
  }
  clearWordModeNote();
  let found = find(from);
  // A word in focus inside a chunk (opened on its own from the chunk's sheet): its neighbours in the chunk are passed over.
  const around = definition.value ? chunkWordsAround(from) : null;
  while (found && around?.words.includes(firstPiece(found.span))) found = find(found.span);
  if (found) {
    if (dir === 1) rememberStep(from, found.span);
    tipDone('word-by-word');
    stepTo(found.span, found.onScreen);
    return;
  }
  crossing = dir;
  wordModeNote.value = dir === 1 ? 'last' : 'first';
}

/** On into the next or previous chapter, after the press that said so. */
async function cross(from: HTMLElement, dir: 1 | -1): Promise<void> {
  const section = reader.sectionIndex.value;
  const found = await reader.crossFrom(from, dir, stopAtKnown.value);
  if (!found) {
    // The popup's word is still on the page when the book has no further section; if it is not, the mode ends.
    if ((definition.value || onPhraseSheet()) && from.isConnected) wordModeNote.value = dir === 1 ? 'book-end' : 'book-start';
    else definition.value = null;
    return;
  }
  if (reader.sectionIndex.value !== section || found.label) {
    // Placeholder text, for the writer.
    showNotice(found.label ? `Moved to “${found.label}”` : `Moved to the ${dir === 1 ? 'next' : 'previous'} chapter`);
  }
  if (dir === 1) rememberStep(from, found.span);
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
  const stored = setLevelBy(source, word, () => reader.setLevel(word, level));
  sayLevelInHeader(word, level, stored);
  if (move) stepAfterMark(word, level);
}

/** How long a marked word's knock lasts (book-words.css, .hl-word-knock: --dur-knock), with a little to spare. */
const KNOCK_MS = 250;

/**
 * The word just marked is struck down and springs back as the panel moves on, and the fill of the word in focus leaves a fading
 * copy on it (motion round 1 done wide, 9 Dec: study B, "Typewriter knock and afterimage", where today's settling wash
 * came seventh of eight), so the reader feels the mark land and sees which word took it. Neither is waited on. Started
 * again in the next frame if the same word is marked twice in a row: never by reading the book's layout to restart it,
 * which lays out the whole chapter.
 */
function knock(span: HTMLElement): void {
  leaveWordFillTrail();
  span.classList.remove('hl-word-knock');
  requestAnimationFrame(() => {
    span.classList.add('hl-word-knock');
    window.setTimeout(() => span.classList.remove('hl-word-knock'), KNOCK_MS);
  });
}

/**
 * The step after a mark, taken before the level is stored: a later copy of a word just marked Known still wears its
 * old level then, so it is passed over here, as Next will pass it over once the level shows.
 */
function stepAfterMark(marked: HTMLElement, level: Level): void {
  knock(marked);
  const includeKnown = stopAtKnown.value;
  const passOver = (span: HTMLElement) => level === KNOWN && !includeKnown && span.dataset.word === marked.dataset.word;
  nextOpenMovesOn();
  step(1, (from) => {
    let found = reader.wordBeside(from, 1, includeKnown);
    while (found && passOver(found.span)) found = reader.wordBeside(found.span, 1, includeKnown);
    return found;
  });
}

/**
 * The panel's top row says the level just set, with Undo (stories Q11 and MA1), until the reader's next step: the word
 * the level was set on goes back to the level it had, wherever the panel is by then. The message always names the
 * word ("hermano: Learning", story RT4), so a word moved on to does not look marked, and pressing the level a word
 * has already (Unknown on a word with no level) still says it took ("camina: Unknown").
 */
function sayLevelInHeader(span: HTMLElement, level: Level, stored: Promise<void>): void {
  const word = span.dataset.word;
  if (!word) return;
  const lang = language.value;
  const before = vocabulary.level(lang, word);
  const beforeAt = before === 0 ? undefined : vocabulary.changedAt(lang, vocabulary.levelWord(lang, word));
  void stored.then(() =>
    showHeaderNote({
      text: `${wordAsWritten(span)}: ${levelOf(levels.value, level).name}`,
      undone: `${wordAsWritten(span)}: back to ${levelOf(levels.value, before).name}`,
      undo: () => {
        clearHeaderNote();
        // Level and date as they were (putBack): an undo is not a change the reader made today.
        void putBack(vocabulary, lang, [{ word, level: before, ...(beforeAt !== undefined && { changed: beforeAt }) }], { byWord: true });
      },
    }),
  );
}

/** A word as the text shows it, its pieces joined (a word split by markup is one word). */
const wordAsWritten = (span: HTMLElement): string => (span.textContent ?? '').replace(/\s+/g, ' ').trim();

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
  const found = reader.wordBeside(span, 1, stopAtKnown.value);
  if (found) {
    rememberStep(span, found.span);
    nextOpenMovesOn();
    keepSheetSizeOnce.next = true;
    open(found.span, found.onScreen);
  }
  else {
    // The last word of the chapter was a name: its definition stays, and the popup says there is no next word here.
    defineWord(span);
    crossing = 1;
    wordModeNote.value = 'last';
  }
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
  ignoreAndGoOn(() => addName(lang, context.printed, popup.word));
}

/**
 * Ignore the word in focus with `change`, then open the next word on its first tab: the Fix tab Ignore was pressed
 * in has nothing to fix on the next word (R18).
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
  ignoreAndGoOn(() => addNameRun(language.value, text));
}

/**
 * Name on a phrase's line (NM4): the phrase becomes one word that is a name, and is not saved as a phrase. The sheet
 * closes, and the word after the phrase opens with the undo in its state line.
 */
export function namePhrase(): void {
  const shown = shownPhrase();
  const last = shown?.words.at(-1);
  if (!shown || !last) return;
  const place = placeOf(last);
  undoInPopup(
    () => {
      closePhrase();
      addNameRun(language.value, shown.text);
      reader.finishMarking();
      const span = place ? spanAt(place) : null;
      if (!span) return;
      const found = reader.wordBeside(span, 1, stopAtKnown.value);
      if (found) {
        nextOpenMovesOn();
        open(found.span, found.onScreen);
      }
      else defineWord(span);
    },
    (undo) => async () => keepWordAfter(() => void undo()),
  );
}

/** What may stand between the words of a phrase made one word (story FX6): a space, a hyphen or an apostrophe. */
const JOINABLE_PHRASE = /^[\p{L}\p{M}\p{N}\s\-‐‑'’]+$/u;

/** Whether the phrase on the sheet may be made one word: several words of the page, nothing but spaces, hyphens and apostrophes between them. */
export function phraseJoinable(): boolean {
  const shown = shownPhrase();
  return !!shown && shown.words.length > 1 && !shown.sentence && !shown.saved && JOINABLE_PHRASE.test(shown.text);
}

/**
 * Make it one word (story FX6): the phrase's words become one word, looked up and counted as one; the phrase's sheet
 * closes and the word opens in its place, with the undo in its state line.
 */
export function joinPhrase(): void {
  const shown = shownPhrase();
  const first = shown?.words[0];
  if (!shown || !first || !phraseJoinable()) return;
  const place = placeOf(first);
  undoInPopup(
    () => {
      closePhrase();
      joinWords(language.value, shown.text);
      reader.finishMarking();
      const span = place ? spanAt(place) : null;
      keepSheetSizeOnce.next = span !== null;
      if (span) open(span, isOnScreen(span));
    },
    (undo) => async () => keepWordAfter(() => void undo()),
  );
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
