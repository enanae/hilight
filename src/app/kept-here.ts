/**
 * Where the reader's words are kept, said plainly (motion round 12, 9 Dec): every level, phrase and note is kept at
 * once in this browser on this device, with no account, so nothing is on another device unless the reader moves a
 * backup there. In discovery 17 of 36 simulated readers did not know this and expected something like iCloud.
 *
 * Said in three places: a row at the top of Vocabulary (1C), once on the message line after the reader's tenth marked
 * word while they have no backup (1B), and with a tick at a chapter end under what was marked (2B).
 */
import { readStored, writeStored } from '../storage';
import { changesSinceBackup, daysAgoText, lastCopySaved } from './backup-reminder';
import { deviceHere, sendsCopies, thisDevice, type DeviceKind } from './device-kind';
import { formatCount } from './format';

/** The icon for this device: a phone (or tablet) or a computer. */
export function deviceIcon(kind: DeviceKind = thisDevice()): 'device-phone' | 'device-computer' {
  return sendsCopies(kind) ? 'device-phone' : 'device-computer';
}

/** "Kept on this iPhone" (at a chapter end, beside a tick). */
export function keptHere(kind: DeviceKind = thisDevice()): string {
  return `Kept on ${deviceHere(kind)}`;
}

/**
 * Vocabulary's row: "Kept on this iPhone. Last backup 3 days ago, 38 words changed since." or, with no backup yet,
 * "Kept only on this iPhone. No backup yet."
 */
export function keptHereLine(now = Date.now(), kind: DeviceKind = thisDevice(), saved = lastCopySaved(), changed = changesSinceBackup()): string {
  if (saved === undefined) return `Kept only on ${deviceHere(kind)}. No backup yet.`;
  const since = changed === 0 ? 'no words changed since' : `${formatCount(changed)} ${changed === 1 ? 'word' : 'words'} changed since`;
  return `${keptHere(kind)}. Last backup ${daysAgoText(saved, now)}, ${since}.`;
}

export const TOLD_KEPT_HERE_KEY = 'hilight-told-kept-here';
/** How many marked words, with no backup yet, before the reader is told once where they are kept. */
export const TELL_AFTER_WORDS = 10;

/** The message said once: where the words are, and what keeps them safe. */
export function keptHereMessage(kind: DeviceKind = thisDevice()): string {
  const other = sendsCopies(kind) ? 'if you change phones' : 'if this computer is lost or the browser is cleared';
  return `Your words are kept on ${deviceHere(kind)}, in this browser, not online. Back up to keep them ${other}.`;
}

/**
 * Whether to tell the reader where their words are kept, now: once ever, after `TELL_AFTER_WORDS` words changed with
 * no backup made. Marks it told when it says yes.
 */
export function tellKeptHereNow(changed: number, saved = lastCopySaved()): boolean {
  if (saved !== undefined || changed < TELL_AFTER_WORDS || readStored(TOLD_KEPT_HERE_KEY) === '1') return false;
  writeStored(TOLD_KEPT_HERE_KEY, '1');
  return true;
}
