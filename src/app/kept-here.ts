/**
 * Where the reader's words are kept, said plainly (motion round 12, 9 Dec): every level, phrase and note is kept at
 * once in this browser on this device, with no account, so nothing is on another device unless the reader moves a
 * backup there. In discovery 17 of 36 simulated readers did not know this and expected something like iCloud.
 *
 * Said in two places: once on the message line after the reader's tenth marked word while they have no backup (1B),
 * and with a tick at a chapter end under what was marked (2B). The row at the top of Vocabulary (1C) was taken out
 * (Ane, 10 Dec): a box on every visit.
 */
import { readStored, writeStored } from '../storage';
import { lastCopySaved } from './backup-reminder';
import { deviceHere, sendsCopies, thisDevice, type DeviceKind } from '../device-kind';
import { currentPlace } from '../home-screen';
import { BACKUP_BRINGS_BACK, deletesAfterSevenDays, isSafari, riskClues, type RiskClues } from './backup-risk';

/** "Kept on this iPhone" (at a chapter end, beside a tick). */
export function keptHere(kind: DeviceKind = thisDevice()): string {
  return `Kept on ${deviceHere(kind)}`;
}

export const TOLD_KEPT_HERE_KEY = 'hilight-told-kept-here';
/** How many marked words, with no backup yet, before the reader is told once where they are kept. */
export const TELL_AFTER_WORDS = 30;

/** Whether HiLight is open as an app of its own (from the Home Screen, or installed), where no browser is in sight. */
function openAsApp(): boolean {
  if (currentPlace() === 'ios-home-screen') return true;
  try {
    return typeof matchMedia === 'function' && matchMedia('(display-mode: standalone)').matches;
  } catch {
    return false;
  }
}

/**
 * The message said once: where the words are, and what keeps them safe. Opened from the Home Screen, the reader sees
 * no browser, so the words are said to be in the HiLight app (D-003), as persist.ts says it.
 */
export function keptHereMessage(kind: DeviceKind = thisDevice(), app = openAsApp(), clues: RiskClues | null = riskClues()): string {
  // Where the browser deletes the words after seven days without a visit, that is said first: the reader learnt it
  // only on the start page, after the words were gone (walk of 21 Dec 2026).
  if (!app && clues && deletesAfterSevenDays(clues)) {
    const browser = isSafari(clues.userAgent) ? 'Safari' : 'this browser';
    return `Your words are saved only in ${browser} on ${deviceHere(kind)}. Open HiLight at least once a week, or ${browser} will delete them. ${BACKUP_BRINGS_BACK}`;
  }
  const other = sendsCopies(kind) ? `if you get a new ${kind === 'iPad' || kind === 'Android tablet' ? 'tablet' : 'phone'}` : app ? 'if this computer is lost' : 'if this computer is lost or the browser is cleared';
  return `Your words are kept on ${deviceHere(kind)}, ${app ? 'in the HiLight app' : 'in this browser'}, not online. Back up to keep them ${other}.`;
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
