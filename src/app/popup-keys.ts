/**
 * Keys that work while the definition popup is open (see handleKeydown in
 * shortcuts.ts). A level digit sets the word's level, as the popup's status
 * buttons do, and closes the popup. The forward / back arrow, N and P open
 * the next / previous word that review would stop at, in the part (chapter)
 * of the popup's word. Shift with a digit sets the level and then opens the
 * next word. A word that is not on screen is not scrolled to at once: the
 * popup says where it is (popupNote), and the same key again goes there.
 */
import { effect, signal } from '@preact/signals';
import { smoothScroll } from '../reader/axis';
import { isVocabularySpan } from '../reader/highlighter';
import { blockWords, phrase, shownPhrase } from '../phrases/selection';
import { blockOf } from '../text/blocks';
import { defineWord, extendSelection, pressedWordSpan, reader, scrollerOf, wordPieces } from './actions';
import { definition, levels } from './state';

/** What the popup says after a step key: the word is further on / back, or there is none in that direction in this part. */
export type PopupNote = 'ahead' | 'behind' | 'last' | 'first';

export const popupNote = signal<PopupNote | null>(null);

/** The word a second press of `key` goes to. */
let pending: { key: string; span: HTMLElement } | null = null;

export function clearPopupStep(): void {
  pending = null;
  popupNote.value = null;
}

// Another word's popup, or none, ends the step; a lookup arriving for the same word does not.
let shownAnchor: DOMRect | null = null;
effect(() => {
  const anchor = definition.value?.anchor ?? null;
  if (anchor === shownAnchor) return;
  shownAnchor = anchor;
  clearPopupStep();
});
// A click anywhere is another action. Not at pointerdown: the line going would move the sheet's top, and its
// buttons with it, between the press and the click. A press outside the popup closes it anyway.
window.addEventListener('click', () => popupNote.value && clearPopupStep(), true);

/** A key the popup reacts to: `level`, a digit's place in the reader's levels (1 for the first); `dir`, a step to the next / previous word. */
interface PopupKey {
  /** Which key it was, to tell a second press of the same key. */
  key: string;
  level?: number;
  dir?: 1 | -1;
}

/** In vertical text the down and up arrows go along the column, as in review. */
const VERTICAL_STEPS: Record<string, 1 | -1> = { ArrowDown: 1, ArrowUp: -1 };

/**
 * The digit of a digit key, from the key's place on the keyboard
 * (event.code): with Shift, event.key is "!" on a US keyboard and something
 * else on others, and on a French keyboard the digit itself needs Shift. The
 * number pad counts too, though not with Num Lock off (it then sends End, the
 * arrows and so on). Without a code (some virtual keyboards), the key itself.
 */
function digitOf(event: KeyboardEvent): number | null {
  const code = /^(Digit|Numpad)([1-9])$/.exec(event.code ?? '');
  if (code) {
    if (code[1] === 'Numpad' && !/^\d$/.test(event.key) && !event.shiftKey) return null;
    return Number(code[2]);
  }
  return /^[1-9]$/.test(event.key) ? Number(event.key) : null;
}

function popupKey(event: KeyboardEvent): PopupKey | null {
  if (event.ctrlKey || event.metaKey || event.altKey) return null;
  const digit = digitOf(event);
  if (digit !== null) return event.shiftKey ? { key: `Shift+${digit}`, level: digit, dir: 1 } : { key: String(digit), level: digit };
  const letter = event.key.toLowerCase();
  if (letter === 'n') return { key: 'n', dir: 1 };
  if (letter === 'p') return { key: 'p', dir: -1 };
  const vertical = reader.vertical?.value === true;
  if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
    // The arrow that points the way the text runs: left in right-to-left and in vertical text.
    const forward = reader.rtl.value || vertical ? 'ArrowLeft' : 'ArrowRight';
    return { key: event.key, dir: event.key === forward ? 1 : -1 };
  }
  const along = vertical ? VERTICAL_STEPS[event.key] : undefined;
  return along ? { key: event.key, dir: along } : null;
}

/** The step along the text of an arrow key: 1 the way the text runs, -1 back; null for another key. */
function arrowStep(key: string): 1 | -1 | null {
  const vertical = reader.vertical?.value === true;
  if (key === 'ArrowLeft' || key === 'ArrowRight') return key === (reader.rtl.value || vertical ? 'ArrowLeft' : 'ArrowRight') ? 1 : -1;
  return (vertical ? VERTICAL_STEPS[key] : undefined) ?? null;
}

/**
 * Shift with the forward / back arrow while a word's definition or a phrase's
 * sheet is open: the phrase's far end moves one word along the text (from a
 * word, a phrase of two starts), within the block and up to 12 words; back to
 * one word, that word's definition opens again. Returns whether the key was taken.
 */
export function handlePhraseKey(event: KeyboardEvent): boolean {
  if (!event.shiftKey || event.ctrlKey || event.metaKey || event.altKey) return false;
  const dir = arrowStep(event.key);
  if (dir === null) return false;
  const shown = shownPhrase();
  const word = shown ? null : definition.value ? popupWord() : null;
  const end = shown?.focus ?? word;
  if (!end) return false;
  event.preventDefault();
  clearPopupStep();
  const words = blockWords(blockOf(end));
  const next = words[words.indexOf(end) + dir];
  if (!next) {
    // The block ends here: the sheet says so.
    if (shown) phrase.value = { ...shown, limit: 'block' };
    else popupNote.value = dir === 1 ? 'last' : 'first';
    return true;
  }
  extendSelection(next, shown?.anchor ?? word);
  return true;
}

/** The popup's word: the first piece of a word cut by markup, as review and the reader's word list have it. */
function popupWord(): HTMLElement | null {
  const span = pressedWordSpan();
  return span ? (wordPieces(span)[0] ?? span) : null;
}

/**
 * Apply a key pressed while the popup is open, from anywhere on the page but
 * a text field. Returns whether the key was the popup's (it then does nothing
 * else); any other key also ends a step waiting for its second press.
 */
export function handlePopupKey(event: KeyboardEvent): boolean {
  if (!definition.value) return false;
  const action = popupKey(event);
  const waiting = pending;
  const again = action !== null && waiting !== null && waiting.key === action.key;
  clearPopupStep();
  if (!action) return false;
  event.preventDefault();
  if (again) {
    goTo(waiting.span);
    return true;
  }
  const word = popupWord();
  if (action.level !== undefined) {
    // A name or a grammar word has no level to set.
    if (!word || !isVocabularySpan(word)) return true;
    const level = levels.value[action.level - 1];
    if (!level) return true;
    const stored = reader.setLevel(word, level.id);
    if (action.dir === undefined) {
      definition.value = null;
      return true;
    }
    // The step waits for the level, so that a later copy of the same word, now known, is passed over.
    void stored.then(() => step(word, action.dir!, action.key));
    return true;
  }
  if (action.dir !== undefined) step(word, action.dir, action.key);
  return true;
}

/** Open the next / previous word if it is on screen; else say where it is and wait for the same key again. */
function step(from: HTMLElement | null, dir: 1 | -1, key: string): void {
  if (!definition.value) return;
  const found = from ? reader.wordBeside(from, dir) : null;
  if (!found) {
    popupNote.value = dir === 1 ? 'last' : 'first';
    return;
  }
  if (found.onScreen) {
    defineWord(found.span);
    return;
  }
  pending = { key, span: found.span };
  popupNote.value = dir === 1 ? 'ahead' : 'behind';
}

/** How long a smooth scroll may take before the word's popup opens anyway. */
const SCROLL_WAIT_MS = 1000;

/**
 * Scroll a word into the middle of the screen, then open its popup. The open
 * popup closes first, since it closes on a scroll anyway and would stand at
 * the old place while the page moves.
 */
function goTo(span: HTMLElement): void {
  if (!span.isConnected) return;
  definition.value = null;
  const behavior = smoothScroll();
  const scroller = scrollerOf(span);
  span.scrollIntoView?.({ block: 'center', behavior });
  let done = false;
  const open = () => {
    if (done) return;
    done = true;
    clearTimeout(timer);
    scroller?.removeEventListener('scrollend', open);
    // After the last scroll event of the frame, which would close a popup opened before it.
    requestAnimationFrame(() => {
      if (span.isConnected && !definition.value) defineWord(span);
    });
  };
  const timer = setTimeout(open, behavior === 'smooth' && scroller ? SCROLL_WAIT_MS : 0);
  if (behavior === 'smooth') scroller?.addEventListener('scrollend', open);
}
