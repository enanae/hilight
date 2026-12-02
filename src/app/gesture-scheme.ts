/**
 * The reader's choice of gestures for a finger on the page (launch plan A9,
 * docs/gestures.md; the schemes in reader/gestures.ts), kept in localStorage.
 * Two are offered:
 *
 * - 'hold-menu' (the default, "Tap for definition"): a tap gives the meaning;
 *   a hold outlines the word and shows its levels above it at once: slide up
 *   into them for a level, along the line for a phrase, or lift for the meaning;
 * - 'ring' (the gestures from before, "Tap to change level"): a tap moves a word
 *   one level along, hold and lift gives the meaning, hold and slide the
 *   levels, a slide along the line a phrase.
 *
 * The other schemes of the trial ('phone', 'tap-opens', 'mix') are no longer
 * offered (2026-12-02): a reader who chose one gets the default.
 */
import { effect, signal } from '@preact/signals';
import type { GestureScheme } from '../reader/gestures';
import { readStored, writeStored } from '../storage';

export const GESTURE_SCHEME_KEY = 'hilight-touch-gestures';
const DEFAULT_SCHEME: GestureScheme = 'hold-menu';
export const OFFERED_SCHEMES: readonly GestureScheme[] = ['hold-menu', 'ring'];

const isOffered = (value: unknown): value is GestureScheme => OFFERED_SCHEMES.includes(value as GestureScheme);

function storedScheme(): GestureScheme {
  const stored = readStored(GESTURE_SCHEME_KEY);
  return isOffered(stored) ? stored : DEFAULT_SCHEME;
}

export const gestureScheme = signal<GestureScheme>(storedScheme());
effect(() => void writeStored(GESTURE_SCHEME_KEY, gestureScheme.value));

/** Whether a tap on a word gives its meaning (else it moves the word one level along, if the reader has not turned that off). */
export function tapGivesMeaning(scheme: GestureScheme): boolean {
  return scheme === 'tap-opens' || scheme === 'mix' || scheme === 'hold-menu';
}
