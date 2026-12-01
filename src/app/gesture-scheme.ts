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
 *   (lifting without sliding chooses nothing), a slide along the line a phrase.
 */
import { effect, signal } from '@preact/signals';
import { GESTURE_SCHEMES, type GestureScheme } from '../reader/gestures';
import { readStored, writeStored } from '../storage';

export const GESTURE_SCHEME_KEY = 'hilight-gestures';

const isGestureScheme = (value: unknown): value is GestureScheme => GESTURE_SCHEMES.includes(value as GestureScheme);
const stored = readStored(GESTURE_SCHEME_KEY);

export const gestureScheme = signal<GestureScheme>(isGestureScheme(stored) ? stored : 'ring');
effect(() => void writeStored(GESTURE_SCHEME_KEY, gestureScheme.value));
