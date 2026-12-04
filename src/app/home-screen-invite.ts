/**
 * The Home Screen invitation (story O5). On an iPhone or iPad in Safari, once the reader has saved 50 words, the slip
 * asks "Keep HiLight on your Home Screen?" with How and ×. How opens a sheet with the three steps and the button that
 * makes the file the Home Screen app opens (HomeScreenHow.tsx). × means not now: it asks again after another 500 saved
 * words, and never a third time. The count is kept in localStorage, so it survives reloads.
 */
import { readStored, writeStored } from '../storage';
import { currentPlace } from './home-screen';
import { homeScreenHowOpen } from './light-surfaces';
import { actionToast, type ActionToast } from './state';

export const HOME_SCREEN_INVITE_KEY = 'hilight-home-screen-invite';
/** Saved words before the first ask. */
export const FIRST_ASK_AFTER = 50;
/** Saved words after a "not now" before the second ask. */
export const ASK_AGAIN_AFTER = 500;
/** How many times it asks at most. */
const MOST_ASKS = 2;

/** Placeholder text, for the writer. */
export const INVITE = 'Keep HiLight on your Home Screen?';
const INVITE_DETAIL = 'It opens like an app and keeps your words safer.';
const HOW = 'How';

interface Tally {
  /** Words saved in Safari on this device, counted from the first. */
  saved: number;
  /** Times it was put away with ×. */
  declined: number;
  /** `saved` at which it asks next. */
  next: number;
  /** How was pressed: it never asks again. */
  taken: boolean;
}

function readTally(): Tally {
  const fresh: Tally = { saved: 0, declined: 0, next: FIRST_ASK_AFTER, taken: false };
  try {
    const stored = JSON.parse(readStored(HOME_SCREEN_INVITE_KEY) ?? 'null') as Partial<Tally> | null;
    return { ...fresh, ...stored };
  } catch {
    return fresh;
  }
}

const writeTally = (tally: Tally) => void writeStored(HOME_SCREEN_INVITE_KEY, JSON.stringify(tally));

const finished = (tally: Tally) => tally.taken || tally.declined >= MOST_ASKS;

/** Count words just saved (given a level other than none); ask when the count is reached. Only in Safari on iOS. */
export function countSavedWords(count: number, place = currentPlace()): void {
  if (count <= 0 || place !== 'ios-browser') return;
  const tally = readTally();
  if (finished(tally)) return;
  tally.saved += count;
  writeTally(tally);
  if (tally.saved >= tally.next) ask();
}

/** The slip's ask; it waits while another message with a button is shown, and comes with the next saved word. */
function ask(): void {
  if (actionToast.value !== null) return;
  const invitation: ActionToast = { message: INVITE, detail: INVITE_DETAIL, label: HOW, run: showHow, dismissed: notNow };
  actionToast.value = invitation;
}

function showHow(): void {
  writeTally({ ...readTally(), taken: true });
  homeScreenHowOpen.value = true;
}

function notNow(): void {
  const tally = readTally();
  writeTally({ ...tally, declined: tally.declined + 1, next: tally.saved + ASK_AGAIN_AFTER });
}
