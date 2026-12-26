/**
 * What can happen to words that are in no backup (Ane, 15 Dec: "the words being on the computer sounds very safe, but
 * i'm in safari and the words will be gone in a week"). The start page's Backups card says it in one short sentence
 * (cardSentence); the Backups page says where the words are and explains the rest (whereWordsAre, aboutBackups). Only
 * where the words will really be deleted is that said as a warning, with what the reader can do about it.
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
import { daysAgoText } from './days-ago';
import { formatCount } from './format';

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

/** The browser as the reader knows it, inside a sentence: "Safari", or "this browser". */
function browserHere({ userAgent }: RiskClues): string {
  return isSafari(userAgent) ? 'Safari' : 'this browser';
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

/**
 * The seven days, for the browsers that count them (deletesAfterSevenDays): first what to do, then why. "Open HiLight
 * at least once a week, or Safari will delete them" gave new readers a fright, though the backup was named in the next
 * line, and told a reader about to travel nothing that they could do (26 Dec 2026).
 */
export const BEFORE_A_LONG_BREAK = 'Make a backup before you stay away from HiLight for more than a week.';

/** Why: said under BEFORE_A_LONG_BREAK. */
export function whyBeforeALongBreak(clues: RiskClues): string {
  return `In ${browserHere(clues)}, data from a website is deleted after seven days without a visit. With a backup, you can get your words back.`;
}

/** Once every word is in a backup: where to keep the file, and what to do after a long break where the words are deleted. */
export function onceBackedUp(clues: RiskClues): string {
  const keep = `Keep a copy of the backup file somewhere else too, such as in an email to yourself, in case ${deviceHere(clues.device)} is lost or breaks.`;
  return deletesAfterSevenDays(clues) ? `${keep} If your words are gone after a long break, there will be a Restore from backup button on Home.` : keep;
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
  return `With a backup, you can get them back if ${here} is lost or breaks, or if the data in this browser is deleted.`;
}

/** What the Backups page explains under the state of the last backup. */
export function aboutBackups(clues: RiskClues, everyWordInBackup: boolean): string {
  if (everyWordInBackup) return onceBackedUp(clues);
  return deletesAfterSevenDays(clues) ? whyBeforeALongBreak(clues) : whyBackUp(clues);
}

/**
 * What stands on the start page's Backups card (26 Dec 2026: two paragraphs stood above the button). `saved`: when
 * the last backup was made, undefined with none; `changed`: how many words have changed since.
 */
export function cardSentence(clues: RiskClues, saved: number | undefined, changed: number): string {
  const none = saved === undefined;
  if ((none || changed > 0) && deletesAfterSevenDays(clues)) {
    const beforeABreak = 'before you stay away from HiLight for more than a week';
    if (none) return `Make a backup ${beforeABreak}, so that you don’t lose your words.`;
    return `${wordsChanged(changed)} since your last backup. Make a new one ${beforeABreak}.`;
  }
  if (none) return `With a backup, you can get your words back if ${deviceHere(clues.device)} is lost or breaks.`;
  return `Your last backup was ${daysAgoText(saved)}. ${sinceLastBackup(changed)}`;
}

/** "Since then, 46 words have changed.", or that they are all in the last backup. */
export function sinceLastBackup(changed: number): string {
  return changed === 0 ? 'All your words are in it.' : `Since then, ${wordsChanged(changed)}.`;
}

const wordsChanged = (changed: number): string => `${formatCount(changed)} ${changed === 1 ? 'word has' : 'words have'} changed`;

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
