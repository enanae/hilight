/**
 * What changed (round 6, story Q12): a reader who read with the old reading screen sees one card, once, saying
 * where its parts went. A new reader never sees it: a device with no reading place stored when this version first
 * starts belongs to someone who never saw the old screen, and is marked as told at once.
 */
import { computed, signal } from '@preact/signals';
import { readStored, writeStored } from '../storage';
import { BOOK_POSITIONS_KEY } from './state';

export const WHAT_CHANGED_KEY = 'hilight-told-quieter-screen';

function readDue(): boolean {
  if (readStored(WHAT_CHANGED_KEY) !== null) return false;
  const readBefore = readStored(BOOK_POSITIONS_KEY) !== null;
  if (!readBefore) writeStored(WHAT_CHANGED_KEY, '1');
  return readBefore;
}

const due = signal(readDue());

/** The card is still to be shown. */
export const whatChangedDue = computed(() => due.value);

/** The reader has seen the card: it never shows again. */
export function whatChangedSeen(): void {
  due.value = false;
  writeStored(WHAT_CHANGED_KEY, '1');
}

/**
 * The bottom bar no longer shows how much the reader knows while reading (story PG1): a reader who read before this
 * change is told once, on the same card. A new reader is marked as told at once.
 */
export const KNOWN_HIDDEN_KEY = 'hilight-told-known-hidden';

function readKnownHiddenDue(): boolean {
  if (readStored(KNOWN_HIDDEN_KEY) !== null) return false;
  const readBefore = readStored(BOOK_POSITIONS_KEY) !== null;
  if (!readBefore) writeStored(KNOWN_HIDDEN_KEY, '1');
  return readBefore;
}

const knownHiddenDue = signal(readKnownHiddenDue());

/** The line about the bottom bar is still to be shown. */
export const knownHiddenToTell = computed(() => knownHiddenDue.value);

/** The reader closed the card with the line on it: it never shows again. */
export function knownHiddenSeen(): void {
  knownHiddenDue.value = false;
  writeStored(KNOWN_HIDDEN_KEY, '1');
}

/** For tests: as stored now, as on a fresh load. */
export function reloadWhatChanged(): void {
  due.value = readDue();
  knownHiddenDue.value = readKnownHiddenDue();
}
