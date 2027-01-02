/**
 * The keys of the word-by-word mode (word-mode.ts), which work while a word's
 * definition is open (see handleKeydown in shortcuts.ts):
 *
 * - a level digit marks the word and stays; Shift with it marks and moves on
 *   (so does a plain digit with the "move on after marking" setting);
 * - Space gives the level given last again and moves on;
 * - N / P and the arrows that run along the text (A and D as ← and →) go to the next / previous
 *   word; the other pair of arrows to the line after / before;
 * - Shift with an arrow along the text makes a phrase; S takes the sentence;
 * - I says the word is a name; M switches between every word and words not known;
 * - L, T, W, + (or C) and V press the panel's Listen, Translate the sentence, Show the whole phrase, Add to your lists and
 *   Open in Vocabulary (pressPanelButton): F presses Fix where the panel shows it.
 */
import { ACTION_KEYS, SECOND_KEYS, arrowKeyOf, keyOf, type Action } from './action-keys';
import { wordTab } from './panel-state';
import { PANEL_ROW } from './focus';
import { shownLevels } from './level-order';
import { blockWords, phrase, shownPhrase } from './phrase-selection';
import { blockOf } from '../text/blocks';
import { defineWord, extendSelectionByKey } from './open-word';
import { reader } from './book-reader';
import { definition } from './state';
import { phraseCard } from './phrase-card';
import { UNKNOWN } from '../types';
import {
  clearWordModeNote,
  focusedWord,
  markFocused,
  moveAfterMark,
  onPhraseSheet,
  repeatLastLevel,
  stepLine,
  stepWord,
  switchEveryWord,
  takeSentence,
  toggleIgnore,
} from './word-mode';

/** The key of an action as event.key gives it with Shift up: its letter in lower case (action-keys.ts). */
const letter = (action: Action): string => ACTION_KEYS[action].toLowerCase();

/** Kept for the callers of the step's end: any other action forgets a waiting chapter crossing. */
export const clearPopupStep = clearWordModeNote;

/** What an arrow key does: along the text (1 the way it runs, -1 back), or to another line. */
type ArrowMove = { along: 1 | -1 } | { line: 1 | -1 };

/**
 * The arrow's move. Horizontal text: the arrow that points the way the text
 * runs (left in right-to-left text) goes forward, down and up change line. Vertical text (story V2): ← and ↓
 * go forward through the words, down the column and on to the next column on the left; → and ↑ go back.
 */
function arrowMove(key: string): ArrowMove | null {
  const vertical = reader.vertical?.value === true;
  if (vertical) {
    // Story V2: both ways the text goes, down the column and on to the next column on the left, step forward.
    if (key === 'ArrowDown' || key === 'ArrowLeft') return { along: 1 };
    if (key === 'ArrowUp' || key === 'ArrowRight') return { along: -1 };
    return null;
  }
  if (key === 'ArrowLeft' || key === 'ArrowRight') return { along: key === (reader.rtl.value ? 'ArrowLeft' : 'ArrowRight') ? 1 : -1 };
  if (key === 'ArrowDown') return { line: 1 };
  if (key === 'ArrowUp') return { line: -1 };
  return null;
}

/**
 * The digit of a digit key, from the key's place on the keyboard
 * (event.code): with Shift, event.key is "!" on a US keyboard and something
 * else on others, and on a French keyboard the digit itself needs Shift. The
 * number pad counts too, though not with Num Lock off (it then sends End, the
 * arrows and so on). Without a code (some virtual keyboards), the key itself.
 */
export function digitOf(event: KeyboardEvent): number | null {
  const code = /^(Digit|Numpad)([1-9])$/.exec(event.code ?? '');
  if (code) {
    if (code[1] === 'Numpad' && !/^\d$/.test(event.key) && !event.shiftKey) return null;
    return Number(code[2]);
  }
  return /^[1-9]$/.test(event.key) ? Number(event.key) : null;
}

/**
 * Shift with the forward / back arrow while a word's definition or a phrase's
 * sheet is open: the phrase's far end moves one word along the text (from a
 * word, a phrase of two starts), within the block and up to 12 words; back to
 * one word, that word's definition opens again. Returns whether the key was taken.
 */
export function handlePhraseKey(event: KeyboardEvent): boolean {
  if (!event.shiftKey || event.ctrlKey || event.metaKey || event.altKey) return false;
  const move = arrowMove(event.key);
  if (!move || !('along' in move)) return false;
  const dir = move.along;
  const shown = shownPhrase();
  const word = shown ? null : definition.value ? focusedWord() : null;
  const end = shown?.focus ?? word;
  if (!end) return false;
  event.preventDefault();
  clearWordModeNote();
  const words = blockWords(blockOf(end));
  const next = words[words.indexOf(end) + dir];
  if (!next) {
    // The block ends here: the sheet says so (a word's popup says nothing: its phrase cannot start).
    if (shown) phrase.value = { ...shown, limit: 'block' };
    return true;
  }
  extendSelectionByKey(next, shown?.anchor ?? end);
  return true;
}

/** A digit while a phrase's card is open: the phrase's level, as in a word's card, then the next word where a word's card goes on. */
function handlePhraseLevelKey(event: KeyboardEvent): boolean {
  const shown = shownPhrase();
  const giveLevel = phraseCard.current?.giveLevel;
  if (!shown || !giveLevel || event.ctrlKey || event.metaKey || event.altKey) return false;
  const digit = digitOf(event);
  if (digit === null) return false;
  event.preventDefault();
  if (event.repeat) return true;
  const level = shownLevels.value[digit - 1];
  // Unknown stays on the phrase, as on a word (markFocused).
  if (level) giveLevel(level.id, (event.shiftKey || moveAfterMark.value) && level.id !== UNKNOWN);
  return true;
}

/**
 * The open word panel's button that carries this key (its aria-keyshortcuts), pressed as a click would press it, so
 * that the key does exactly what the button does and the button shows it was pressed. True when there was one.
 */
function pressPanelButton(key: string, event: KeyboardEvent): boolean {
  const popup = document.querySelector('.hl-popup[role="dialog"]:not(.leaving)');
  const button = popup?.querySelector<HTMLButtonElement>(`button[aria-keyshortcuts~="${key}"]:not(:disabled)`);
  if (!button) return false;
  event.preventDefault();
  if (!event.repeat) button.click();
  return true;
}

/** Whether a digit key gives the open word a level that no other key gives: Unknown is the same with Shift as without. */
export function givesLevel(event: KeyboardEvent): boolean {
  const digit = digitOf(event);
  const level = digit === null ? undefined : shownLevels.value[digit - 1];
  return level !== undefined && !(event.shiftKey && level.id === UNKNOWN);
}

/**
 * + presses Add to your lists. It takes Shift on many keyboards, where = is the same key without it. In some countries +
 * or = is on a digit key (Shift+1 in Switzerland, Shift+4 in Turkey): it is then the sign, unless the key gives a level
 * (Shift+3 in Hungary). True when the button was pressed.
 */
function pressLists(event: KeyboardEvent): boolean {
  if (event.ctrlKey || event.metaKey || event.altKey) return false;
  if ((event.key !== ACTION_KEYS.lists && event.key !== '=') || givesLevel(event)) return false;
  return pressPanelButton(ACTION_KEYS.lists, event);
}

/**
 * W on the sheet that Show the whole phrase opened: back to the word it was opened from, so that W goes to the phrase
 * and back again (Ane, 18 Dec). True when there was such a word.
 */
function backToWordShownFrom(event: KeyboardEvent): boolean {
  const from = definition.value ? null : shownPhrase()?.shownFrom;
  if (!from?.isConnected) return false;
  event.preventDefault();
  if (!event.repeat) defineWord(from);
  return true;
}

/**
 * ↑ and ↓ in a step of the word panel that lists rows (Fix, Definitions): from row to row, Enter then pressing the row
 * as a button does (Ane, 18 Dec: "pressing enter here to enter the definition menu does not work"). With no row in
 * focus, ↓ goes to the first and ↑ to the last. True when the key moved focus.
 */
function moveAmongRows(event: KeyboardEvent): boolean {
  if (event.shiftKey || (event.key !== 'ArrowDown' && event.key !== 'ArrowUp')) return false;
  const rows = [...document.querySelectorAll<HTMLButtonElement>(`.hl-popup:not(.leaving) ${PANEL_ROW}`)].filter((row) => !row.disabled && row.getClientRects().length > 0);
  if (rows.length === 0) return false;
  event.preventDefault();
  const at = rows.indexOf(event.composedPath()[0] as HTMLButtonElement);
  const down = event.key === 'ArrowDown';
  const to = at < 0 ? (down ? 0 : rows.length - 1) : Math.min(rows.length - 1, Math.max(0, at + (down ? 1 : -1)));
  rows[to]!.focus();
  return true;
}

/** Enter and Space on a control inside the popup press the control. */
function onControl(event: KeyboardEvent): boolean {
  const target = event.target;
  return target instanceof Element && target.closest('.hl-popup') !== null && target.closest('button, a[href], summary, input, select, textarea') !== null;
}

/**
 * Apply a key pressed while a word's definition is open, from anywhere on the
 * page but a text field. Returns whether the key was the mode's (it then does
 * nothing else).
 */
export function handlePopupKey(event: KeyboardEvent): boolean {
  // Before the levels, since + is on a digit key in some countries.
  if (pressLists(event)) return true;
  if (handlePhraseLevelKey(event)) return true;
  // A phrase's sheet takes the keys that move on; the others are a word's.
  if (!definition.value && !onPhraseSheet()) return false;
  if (event.ctrlKey || event.metaKey || event.altKey) return false;
  const digit = digitOf(event);
  if (digit !== null) {
    event.preventDefault();
    // A held key marks one word: its repeats would mark every word the mode moves on to.
    if (event.repeat) return true;
    clearWordModeNote();
    markFocused(digit, event.shiftKey);
    return true;
  }
  if (event.key === ' ') {
    if (onControl(event) || event.shiftKey) return false;
    event.preventDefault();
    if (event.repeat) return true;
    repeatLastLevel();
    return true;
  }
  if (moveAmongRows(event)) return true;
  const arrow = event.shiftKey ? null : arrowMove(arrowKeyOf(event));
  if (arrow) {
    event.preventDefault();
    if ('along' in arrow) stepWord(arrow.along);
    else stepLine(arrow.line);
    return true;
  }
  if (event.shiftKey) return false;
  switch (keyOf(event).toLowerCase()) {
    case letter('next'):
      event.preventDefault();
      stepWord(1);
      return true;
    case letter('previous'):
      event.preventDefault();
      stepWord(-1);
      return true;
    case letter('ignore'):
      event.preventDefault();
      clearWordModeNote();
      toggleIgnore();
      return true;
    case letter('wholePhrase'):
      return backToWordShownFrom(event) || pressPanelButton(keyOf(event).toUpperCase(), event);
    case SECOND_KEYS.lists.toLowerCase():
    case letter('listen'):
    case letter('translate'):
    case letter('vocabulary'):
      return pressPanelButton(keyOf(event).toUpperCase(), event);
    case letter('fix'):
      // The low panel's Fix button where it shows one; else the word's Fix step (story FX1); a phrase has none.
      if (pressPanelButton(ACTION_KEYS.fix, event)) return true;
      if (!definition.value?.context) return false;
      event.preventDefault();
      wordTab.value = 'fix';
      return true;
    case 's':
      event.preventDefault();
      clearWordModeNote();
      takeSentence();
      return true;
    case letter('everyWord'):
      event.preventDefault();
      clearWordModeNote();
      switchEveryWord(false);
      return true;
  }
  return false;
}
