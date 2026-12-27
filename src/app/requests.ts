/**
 * Requests: what HiLight asks of the reader, with a button (round A, story MA6). None shows as the app or a book opens:
 * each waits for the next chapter end, the book's own pause, and shows there as a card above Go on to …, one per
 * chapter end, the most urgent first (the storage note, then the backup reminder, then where the words are kept, then the Home Screen invite, then the offer of the translation for
 * better definitions).
 * A request about words at risk that has waited 30 minutes of reading with no chapter end reached shows above the
 * bottom bar instead, once the reader has read for a minute in this visit, until it is answered or put away
 * (overdueRequest).
 */
import { computed, signal } from '@preact/signals';
import { readStored, writeStored } from '../storage';
import type { MessagePlace } from './state';

export type RequestId = 'storage' | 'backup' | 'kept-here' | 'home-screen' | 'translation';

export interface Request {
  id: RequestId;
  message: string;
  /** A second, smaller line under the message. */
  detail?: string;
  /** The button's name ("Back up", "How"). */
  label: string;
  /** What the button does; what came of it is said `at` the card, when given (a toast otherwise). */
  run(at?: RequestAnswerAt): void;
  /** The button opens a sheet over the chapter's end: nothing there can slide under the finger, so the card keeps no room. */
  opensSheet?: true;
  /** Runs when the reader puts it away (Not now or ×). */
  dismissed?(): void;
  /** About words that could be lost: it does not wait past READING_CAP_MS of reading for a chapter end. */
  atRisk: boolean;
}

/** Where a request's card says what came of its button: the chapter end's card, in place of its buttons (MA4). */
export interface RequestAnswerAt {
  place: MessagePlace;
  key: string;
}

/** Most urgent first. */
const ORDER: readonly RequestId[] = ['storage', 'backup', 'kept-here', 'home-screen', 'translation'];

/** The requests waiting, most urgent first. */
export const waitingRequests = signal<readonly Request[]>([]);

/** How long a request about words at risk waits for a chapter end, in time spent reading. */
export const READING_CAP_MS = 30 * 60 * 1000;

/**
 * Reading time since a chapter end was last reached (or since a request at risk was last answered or put away), in ms.
 * Kept across visits (B3): counted per visit, a reader of 20 minutes a day who never reached a chapter end was never
 * told that Safari may delete their words.
 */
const READ_SINCE_END_KEY = 'hilight-read-since-end';
const readSinceEnd = signal(Math.max(0, Number(readStored(READ_SINCE_END_KEY)) || 0));
function setReadSinceEnd(ms: number): void {
  readSinceEnd.value = ms;
  writeStored(READ_SINCE_END_KEY, String(ms));
}

/**
 * Reading time in this visit before a request that waited too long shows. The wait is counted across visits (B3), so
 * on a return it was often over before the first line was read, and the request came in the first second with
 * everything else an update had to say (Ane, 21 Dec 2026). The reader first gets back into the book.
 */
export const SETTLE_IN_MS = 60 * 1000;
/** Reading time in this visit, in ms (not stored). */
const readThisVisit = signal(0);

/** The request about words at risk that waited too long: it shows above the bottom bar (Toasts.tsx). */
export const overdueRequest = computed(() => (readSinceEnd.value >= READING_CAP_MS && readThisVisit.value >= SETTLE_IN_MS ? (waitingRequests.value.find((r) => r.atRisk) ?? null) : null));

/** The request a chapter end shows now: the most urgent waiting. */
export const requestForChapterEnd = computed(() => waitingRequests.value[0] ?? null);

/** Ask, at the next chapter end; a request with the same id waiting already is replaced. */
export function ask(request: Request): void {
  const others = waitingRequests.peek().filter((r) => r.id !== request.id);
  waitingRequests.value = [...others, request].sort((a, b) => ORDER.indexOf(a.id) - ORDER.indexOf(b.id));
}

/** Take a request back (it no longer applies: a backup was made). */
export function withdraw(id: RequestId): void {
  if (waitingRequests.peek().some((r) => r.id === id)) waitingRequests.value = waitingRequests.peek().filter((r) => r.id !== id);
}

export function isWaiting(id: RequestId): boolean {
  return waitingRequests.peek().some((r) => r.id === id);
}

/** The reader pressed the request's button; what came of it is said `at` the card, when given. */
export function answer(request: Request, at?: RequestAnswerAt): void {
  withdraw(request.id);
  if (request.atRisk) setReadSinceEnd(0);
  request.run(at);
}

/** The reader put the request away (Not now or ×). */
export function putAway(request: Request): void {
  withdraw(request.id);
  if (request.atRisk) setReadSinceEnd(0);
  request.dismissed?.();
}

/** A chapter end came into view: the wait for one starts again. */
export function chapterEndReached(): void {
  setReadSinceEnd(0);
}

/** `ms` more of reading (a book open and the page in view, see watchReadingTime). */
export function addReadingTime(ms: number): void {
  if (readThisVisit.peek() < SETTLE_IN_MS) readThisVisit.value = readThisVisit.peek() + ms;
  if (waitingRequests.peek().some((r) => r.atRisk)) setReadSinceEnd(readSinceEnd.peek() + ms);
}

/** How often reading time is counted. */
const TICK_MS = 30_000;

/** Count reading time while `reading()` is true and the page is in view. Returns the way to stop. */
export function watchReadingTime(reading: () => boolean): () => void {
  const timer = setInterval(() => {
    if (reading() && document.visibilityState === 'visible') addReadingTime(TICK_MS);
  }, TICK_MS);
  return () => clearInterval(timer);
}
