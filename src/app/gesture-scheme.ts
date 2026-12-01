/**
 * The reader's choice of gestures for a finger on the page, on trial before
 * one is kept (launch plan A9, docs/gestures.md; the schemes in
 * reader/gestures.ts), kept in localStorage:
 *
 * - 'ring' (today's): a tap moves a word one level along, hold and lift gives
 *   the meaning, hold and slide the ring of levels, a slide along the line a phrase;
 * - 'phone': as today, but hold and slide along the line selects a phrase as
 *   text is selected elsewhere on a phone, and hold and slide up opens the ring;
 * - 'tap-opens': a tap gives the meaning, a hold opens the ring at once
 *   (lifting without sliding chooses nothing), a slide along the line a phrase;
 * - 'mix': a tap gives the meaning, hold and lift too, hold and slide along
 *   the line a phrase, hold and slide up the ring;
 * - 'hold-menu': a tap gives the meaning; a hold outlines the word and shows
 *   the top half of the ring above it at once: slide up into it for a level,
 *   along the line for a phrase, or lift for the meaning.
 */
import { effect, signal } from '@preact/signals';
import type { RingShape } from '../levels/ring';
import { GESTURE_SCHEMES, type GestureScheme } from '../reader/gestures';
import { readStored, writeStored } from '../storage';

export const GESTURE_SCHEME_KEY = 'hilight-gestures';

const isGestureScheme = (value: unknown): value is GestureScheme => GESTURE_SCHEMES.includes(value as GestureScheme);
const stored = readStored(GESTURE_SCHEME_KEY);

export const gestureScheme = signal<GestureScheme>(isGestureScheme(stored) ? stored : 'ring');
effect(() => void writeStored(GESTURE_SCHEME_KEY, gestureScheme.value));

/** Whether a tap on a word gives its meaning (else it moves the word one level along, if the reader has not turned that off). */
export function tapGivesMeaning(scheme: GestureScheme): boolean {
  return scheme === 'tap-opens' || scheme === 'mix' || scheme === 'hold-menu';
}

/** The shape the ring of levels is drawn in: the hold menu's top half, else the whole ring. */
export function ringShapeFor(scheme: GestureScheme): RingShape {
  return scheme === 'hold-menu' ? 'half' : 'full';
}
