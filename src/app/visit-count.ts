/**
 * The visit count: on the published site, one anonymous "someone opened
 * HiLight today" to GoatCounter, at most once a day per device, so the
 * maker can see whether anyone uses the app.
 *
 * What is sent is the request alone, with the fixed path below: no cookie,
 * no referrer (which page linked here), no screen size, no title, nothing
 * about books, words or settings. The browser adds what every request
 * carries (the internet address and the browser's name); GoatCounter does
 * not store the address, and the site is set to keep no browser, screen,
 * place or language data (GoatCounter's Settings > Data collection).
 *
 * Nothing is sent when the browser asks sites not to track (Do Not Track or
 * Global Privacy Control), when the reader turns it off in Settings > Data,
 * or anywhere but the published site (a copy run elsewhere, tests).
 *
 * Storage: one localStorage key on this device, { off, last }: the reader's
 * choice and the local date of the last visit counted. It is never sent.
 */
import { signal, type ReadonlySignal } from '@preact/signals';

export const VISIT_COUNT_KEY = 'hilight-visit-count';
/** The published site: the only place a visit is counted. */
export const PUBLISHED_HOST = 'enanae.github.io';
/** One fixed path: every visit is the same "a visit", whatever the reader opened. */
export const VISIT_COUNT_URL = 'https://hilight.goatcounter.com/count?p=%2Fvisit';

interface Stored {
  off?: boolean;
  /** The local date (YYYY-MM-DD) of the last visit counted. */
  last?: string;
}

const on = signal(!read().off);
/** Whether this device counts its visits (Settings > Data). */
export const visitCountOn: ReadonlySignal<boolean> = on;

export function setVisitCount(value: boolean): void {
  on.value = value;
  write({ ...read(), off: !value });
}

/** Counts this visit if nothing stands against it. Called once, as the app starts. */
export function countVisit(day: string = localDate()): Promise<void> {
  if (!shouldCount(day)) return Promise.resolve();
  return send().then(
    () => write({ ...read(), last: day }),
    () => {
      // Offline or blocked: the next start tries again, and the reader is never told.
    },
  );
}

/** Whether the browser asks sites not to track it (Do Not Track or Global Privacy Control). */
export function browserAsksNotToTrack(): boolean {
  const nav = navigator as Navigator & { globalPrivacyControl?: boolean; msDoNotTrack?: string };
  const win = window as Window & { doNotTrack?: string };
  return nav.globalPrivacyControl === true || [nav.doNotTrack, win.doNotTrack, nav.msDoNotTrack].some((v) => v === '1' || v === 'yes');
}

function shouldCount(day: string): boolean {
  if (location.hostname !== PUBLISHED_HOST) return false;
  if (!on.value || browserAsksNotToTrack()) return false;
  return read().last !== day;
}

function send(): Promise<unknown> {
  return fetch(VISIT_COUNT_URL, {
    method: 'GET',
    mode: 'no-cors',
    credentials: 'omit',
    referrerPolicy: 'no-referrer',
    cache: 'no-store',
    keepalive: true,
  });
}

function localDate(): string {
  const now = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

function read(): Stored {
  try {
    const value: unknown = JSON.parse(localStorage.getItem(VISIT_COUNT_KEY) ?? '{}');
    return value && typeof value === 'object' ? (value as Stored) : {};
  } catch {
    return {};
  }
}

function write(value: Stored): void {
  try {
    localStorage.setItem(VISIT_COUNT_KEY, JSON.stringify(value));
  } catch {
    // Storage full or blocked: the choice holds for this visit only.
  }
}
