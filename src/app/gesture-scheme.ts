/**
 * The reader's choice of gestures for a finger on the page (launch plan A9,
 * docs/gestures.md; the schemes in reader/gestures.ts), kept in localStorage.
 * Two are offered:
 *
 * - 'hold-menu' (the default, "Tap for definition"): a tap gives the meaning;
 *   a hold outlines the word and shows its levels above it at once: slide up
 *   into them for a level, along the line for a phrase, or lift for the meaning;
 * - 'ring' ("A tap on a word: Marks it", story QM3; the stored name is the
 *   earlier "Tap to change level"'s): a tap marks a word as tap-marks.ts says
 *   (unmarked to the first level, any level between to Known, Known opens its
 *   definition), a long press and lift gives the definition, a long press and
 *   slide the levels, a slide along the line a phrase.
 *
 * The other schemes of the trial ('phone', 'tap-opens', 'mix') are no longer
 * offered (2026-12-02): a reader who chose one gets the default.
 */
import { effect, signal } from '@preact/signals';
import type { GestureScheme } from '../reader/gestures';
import { readStored, writeStored } from '../storage';
import { pointsWithMouse } from './input-modality';
import { clickChangesLevel } from './level-ring';

export const GESTURE_SCHEME_KEY = 'hilight-touch-gestures';
const DEFAULT_SCHEME: GestureScheme = 'hold-menu';
export const OFFERED_SCHEMES: readonly GestureScheme[] = ['hold-menu', 'ring'];

const isOffered = (value: unknown): value is GestureScheme => OFFERED_SCHEMES.includes(value as GestureScheme);

function storedScheme(): GestureScheme {
  const stored = readStored(GESTURE_SCHEME_KEY);
  return isOffered(stored) ? stored : DEFAULT_SCHEME;
}

/** The scheme where a tap marks the word (QM3); kept under its earlier stored name, so a reader's choice carries over. */
export const TAP_MARKS: GestureScheme = 'ring';

/** Whether the reader has chosen what a tap does, or seen the question (QM1): until then it is asked in the first book. */
export function tapChoiceStored(): boolean {
  return readStored(GESTURE_SCHEME_KEY) !== null;
}

export const gestureScheme = signal<GestureScheme>(storedScheme());
// Stored only once chosen (or once the question is shown, QM1), so that a reader who never chose is still asked.
let loaded = false;
effect(() => {
  const scheme = gestureScheme.value;
  if (loaded) writeStored(GESTURE_SCHEME_KEY, scheme);
  loaded = true;
});

/** Keep the scheme as the reader's choice, as it is now: the question before page one is then not asked (QM1). */
export function keepTapChoice(): void {
  writeStored(GESTURE_SCHEME_KEY, gestureScheme.peek());
}

/** Whether a tap on a word gives its definition (else it marks the word, tap-marks.ts). */
export function tapGivesMeaning(scheme: GestureScheme): boolean {
  return scheme === 'tap-opens' || scheme === 'mix' || scheme === 'hold-menu';
}

/** Set what a finger's tap on a word does: its definition, or marking it. */
export function setTapMarks(marks: boolean): void {
  gestureScheme.value = marks ? TAP_MARKS : 'hold-menu';
  keepTapChoice();
}

/**
 * How to give a word a level, in a sentence's middle ("While you read, … ."), for the device in hand and what a press
 * does on it (R16 T2: the empty word list and practice said "hold a word", which no longer marks it).
 */
export function howToMarkAWord(): string {
  if (pointsWithMouse()) return clickChangesLevel.value ? 'click a word to mark it' : 'click a word, then pick a level under it';
  return tapGivesMeaning(gestureScheme.value) ? 'tap a word, then pick a level under it' : 'tap a word to mark it';
}
