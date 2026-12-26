/**
 * What can happen to words that are in no backup, said on the start page's Backups card (Ane, 15 Dec: "the words
 * being on the computer sounds very safe, but i'm in safari and the words will be gone in a week"). The card names
 * where the words are and why a backup is worth making in this browser. Only where the words will really be deleted
 * is that said as a warning, with what the reader can do about it.
 *
 * - Safari, on a Mac or in an iPhone or iPad tab, deletes a site's stored data after seven days of use without a
 *   visit to the site, whatever the site asks. A web app on the Home Screen or in the Mac's Dock is not affected.
 * - Other browsers on an iPhone or iPad share Safari's engine and its seven-day rule.
 * - Elsewhere, the words are lost with the device, or when the browser's data is deleted: by the reader, or, very
 *   rarely, by the browser when the device is full (one that did not promise to keep it, navigator.storage.persist).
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

/** Where the words are: "Your words are saved only in Safari on this Mac." */
export function whereWordsAre(clues: RiskClues): string {
  const { place, device, standalone } = clues;
  const here = deviceHere(device);
  if (place === 'ios-home-screen' || standalone) return `Your words are saved only on ${here}.`;
  return `Your words are saved only in ${browserHere(clues)} on ${here}.`;
}

/** Whether this browser deletes the site's data after seven days without a visit (Safari, and every iPhone browser tab). */
export function deletesAfterSevenDays({ userAgent, place, device, standalone }: RiskClues): boolean {
  return place === 'ios-browser' || (place === 'elsewhere' && device === 'Mac' && !standalone && isSafari(userAgent));
}

/** With this many saved words and no backup there is much to lose: the seven days are said in red. */
export const MUCH_TO_LOSE = 100;

/** The line under the seven days (Ane, 24 Dec 2026). */
export const BACKUP_BRINGS_BACK = 'With a backup, you can get them back even if you miss a week.';

/** The browser as the reader knows it: "Safari", or "this browser". */
export function browserHere({ userAgent }: RiskClues): string {
  return isSafari(userAgent) ? 'Safari' : 'this browser';
}

/** What the reader can do about the seven days, for the browsers that count them (deletesAfterSevenDays). */
export function openOnceAWeek(clues: RiskClues, them = 'them'): string {
  return `Open HiLight at least once a week, or ${browserHere(clues)} will delete ${them}.`;
}

/**
 * Why a backup is worth making where no seven days are counted. Browsers there hardly ever delete the data of a site
 * that is visited now and then (MDN, "Storage quotas and eviction criteria"), so what a backup does is said, and not
 * that the browser "may delete" the words: that frightened six of six new readers on their first evening, though
 * there was nothing for them to do about it (26 Dec 2026).
 */
export function whyBackUp({ device, place, standalone }: RiskClues): string {
  const here = deviceHere(device);
  if (place === 'ios-home-screen' || standalone) return `With a backup, you can get them back if ${here} is lost or breaks.`;
  return `With a backup, you can get them back if ${here} is lost or breaks, or if the browser’s data is deleted.`;
}

/** Where the words are, with their number while they are few: "Your 12 words are saved only in Safari on this Mac." */
export function wordsHere(clues: RiskClues, words: number): string {
  if (words === 0 || words >= MUCH_TO_LOSE) return whereWordsAre(clues);
  const place = whereWordsAre(clues).replace(/^Your words are /, '');
  return words === 1 ? `Your one word is ${place}` : `Your ${words} words are ${place}`;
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
