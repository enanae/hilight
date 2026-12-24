/**
 * What can happen to words that are in no backup, said on the start page's Backups card (Ane, 15 Dec: "the words
 * being on the computer sounds very safe, but i'm in safari and the words will be gone in a week"). The card names
 * where the words are and the one real risk for this browser, so that the reader knows why to back up.
 *
 * - Safari, on a Mac or in an iPhone or iPad tab, deletes a site's stored data after seven days of use without a
 *   visit to the site, whatever the site asks. A web app on the Home Screen or in the Mac's Dock is not affected.
 * - Other browsers on an iPhone or iPad share Safari's engine and its seven-day rule.
 * - Elsewhere, a browser that did not promise to keep the data (navigator.storage.persist) may delete it when the
 *   device runs short of space.
 * - Where the data is kept, the words are still lost with the device.
 */
import { signal } from '@preact/signals';
import { deviceHere, deviceKindOf, type DeviceKind } from '../device-kind';
import { currentPlace, type HomeScreenPlace } from '../home-screen';

/** Whether the browser promised to keep this site's data: undefined until it answered (persist.ts). */
export const dataKeptByBrowser = signal<boolean | undefined>(undefined);

export interface RiskClues {
  userAgent: string;
  place: HomeScreenPlace;
  device: DeviceKind;
  /** Opened as an installed app (Home Screen, Dock), not in a browser tab. */
  standalone: boolean;
  /** The browser's answer to navigator.storage.persist(); undefined while not known. */
  kept: boolean | undefined;
}

/** Safari itself: other browsers name themselves in the description too, and so does every browser on Android. */
export function isSafari(userAgent: string): boolean {
  return /Safari\//.test(userAgent) && !/Chrome|Chromium|CriOS|FxiOS|EdgiOS|Edg\/|OPR|OPiOS|Firefox|Android|SamsungBrowser/.test(userAgent);
}

/** Where the words are: "Your words are only in Safari on this Mac." */
export function whereWordsAre({ userAgent, place, device, standalone }: RiskClues): string {
  const here = deviceHere(device);
  if (place === 'ios-home-screen' || standalone) return `Your words are only on ${here}.`;
  return `Your words are only in ${isSafari(userAgent) ? 'Safari' : 'this browser'} on ${here}.`;
}

/** Whether this browser deletes the site's data after seven days without a visit (Safari, and every iPhone browser tab). */
export function deletesAfterSevenDays({ userAgent, place, device, standalone }: RiskClues): boolean {
  return place === 'ios-browser' || (place === 'elsewhere' && device === 'Mac' && !standalone && isSafari(userAgent));
}

/** With this many saved words and no backup there is much to lose: the risk is said in red. */
export const MUCH_TO_LOSE = 100;

/** The line under the risk where the browser deletes the words after a week (Ane, 24 Dec 2026). */
export const BACKUP_BRINGS_BACK_ANYWAY = 'With a backup, you can get them back if they are deleted.';
export const BACKUP_BRINGS_BACK = 'With a backup, you can get them back even if you miss a week.';

/**
 * Where a few new words are, and what the reader can do about the seven days, for a reader with fewer than
 * MUCH_TO_LOSE words: the red warning at the first saved word frightened new readers away (interviews, 24 Dec 2026).
 */
export function fewWordsHere(clues: RiskClues, words: number): { where: string; risk: string } {
  const browser = isSafari(clues.userAgent) ? 'Safari' : 'this browser';
  const here = deviceHere(clues.device);
  const one = words === 1;
  return {
    where: words === 0 ? `Your words are saved only in ${browser} on ${here}.` : one ? `Your one saved word is only in ${browser} on ${here}.` : `Your ${words} words are saved only in ${browser} on ${here}.`,
    risk: !deletesAfterSevenDays(clues) ? (riskToWords(clues) ?? '') : `Open HiLight at least once a week, or ${browser} will delete ${one ? 'it' : 'them'}.`,
  };
}

/** The one risk to words that are in no backup, in this browser. */
export function riskToWords(clues: RiskClues): string {
  const { userAgent, place, device, kept } = clues;
  const here = deviceHere(device);
  if (deletesAfterSevenDays(clues)) return `${isSafari(userAgent) ? 'Safari deletes' : 'This browser deletes'} them if you don’t open HiLight for seven days.`;
  if (place === 'elsewhere' && kept !== true) return `This browser may delete them when ${here} runs short of space.`;
  return `If ${here} is lost or breaks, they are gone.`;
}

/** This page's clues. */
export function riskClues(): RiskClues {
  let userAgent = '';
  let device: DeviceKind = 'computer';
  try {
    userAgent = navigator.userAgent;
    device = deviceKindOf(userAgent, navigator.maxTouchPoints ?? 0, Math.min(screen.width, screen.height));
  } catch {
    // No navigator: a computer with an unknown browser.
  }
  const standalone = typeof matchMedia === 'function' && matchMedia('(display-mode: standalone)').matches;
  return { userAgent, place: currentPlace(), device, standalone, kept: dataKeptByBrowser.value };
}
