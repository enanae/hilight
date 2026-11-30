/**
 * The one hint of the reading screen, on this device's first visit with a
 * book open: hold a word for its meaning; slide along a line for a phrase. It
 * goes once the reader has done both, or dismissed it, and never comes back:
 * its key is written the first time it shows, so a later visit has none.
 */
import { computed, signal } from '@preact/signals';
import { readStored, writeStored } from '../storage';

export const FIRST_HINT_KEY = 'hilight-first-hint';

/** Whether this visit may show the hint: none was shown on this device before. Read once, when the app starts. */
const firstVisit = signal(readStored(FIRST_HINT_KEY) === null);
/** What the reader has done of the two, and whether they dismissed it. */
const held = signal(false);
const slid = signal(false);
const dismissed = signal(false);

/** Whether the hint is to be shown now (with a book open: the caller's). */
export const hintShown = computed(() => firstVisit.value && !dismissed.value && !(held.value && slid.value));

/** The hint is on screen: from now on no later visit shows it. */
export function hintSeen(): void {
  if (readStored(FIRST_HINT_KEY) === null) writeStored(FIRST_HINT_KEY, 'seen');
}

/** The reader held a word for its meaning (a long press or a right-click). */
export function heldForMeaning(): void {
  held.value = true;
}

/** The reader selected a phrase by sliding along a line (or dragging with a mouse). */
export function slidForPhrase(): void {
  slid.value = true;
}

export function dismissHint(): void {
  dismissed.value = true;
  writeStored(FIRST_HINT_KEY, 'dismissed');
}

/** For tests: as on a device that has never shown it. */
export function resetHint(): void {
  firstVisit.value = readStored(FIRST_HINT_KEY) === null;
  held.value = false;
  slid.value = false;
  dismissed.value = false;
}
