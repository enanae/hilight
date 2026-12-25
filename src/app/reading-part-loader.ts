/**
 * Fetches the reading app (reading-part.tsx) once, and holds it for App.tsx to draw. main.tsx asks for it at once when
 * a book was open last time, and right after the start page is drawn otherwise.
 *
 * A fetch that fails (a phone on a shaky connection, on its first visit, before the service worker keeps the app's
 * files) is tried again: on Try again, when the device comes back online, when a book is opened, and on its own after a
 * while. Until then the start page stays usable; a book opened meanwhile shows once the reader has arrived.
 */
import { signal } from '@preact/signals';
import { showError, toasts } from './state';

type ReadingPart = typeof import('./reading-part');

/** The reading app once it has arrived. */
export const readingPart = signal<ReadingPart | null>(null);

export const READER_FAILED = 'Could not load the reading screen. Check your internet connection. HiLight will try again as soon as you are back online.';

/** Waits before trying again on its own: a few seconds at first, then less often. */
const RETRY_MS = [3_000, 10_000, 30_000];

let pending: Promise<ReadingPart> | null = null;
let failures = 0;
/** The reader pressed the message's Try again, which takes the message away: a try that fails then says so again. */
let askedAgain = false;
let retryTimer: ReturnType<typeof setTimeout> | undefined;

/** The reading app, fetched the first time; a failed fetch says so, and is tried again on the next call or later. */
export function loadReadingPart(): Promise<ReadingPart> {
  clearTimeout(retryTimer);
  pending ??= import('./reading-part').then(
    (loaded) => {
      readingPart.value = loaded;
      askedAgain = false;
      window.removeEventListener('online', tryAgain);
      // The error no longer applies (MA7): it goes.
      if (toasts.peek().some((toast) => toast.message === READER_FAILED)) toasts.value = toasts.peek().filter((toast) => toast.message !== READER_FAILED);
      return loaded;
    },
    (error: unknown) => {
      pending = null;
      // Said once: later tries on their own that fail too keep quiet. A Try again the reader pressed is answered.
      if (failures === 0 || askedAgain) showError(READER_FAILED, tryAgainAsked);
      askedAgain = false;
      retryTimer = setTimeout(tryAgain, RETRY_MS[Math.min(failures, RETRY_MS.length - 1)]);
      failures++;
      window.addEventListener('online', tryAgain);
      throw error;
    },
  );
  return pending;
}

function tryAgain(): void {
  if (readingPart.peek() === null) loadReadingPart().catch(() => {});
}

/** The message's Try again. */
function tryAgainAsked(): void {
  askedAgain = true;
  tryAgain();
}

/** The reading app, however many tries it takes: resolves once it has arrived, never rejects. Starts a try at once. */
export function readingPartWhenItComes(): Promise<ReadingPart> {
  const arrived = readingPartOnceHere();
  tryAgain();
  return arrived;
}

/**
 * The reading app once it has arrived, without starting a try: for work that can wait. Each try that fails makes the
 * wait before the next one longer, so a second one beside the book's own kept the book closed for half a minute after
 * the connection was back (25 Dec 2026).
 */
export function readingPartOnceHere(): Promise<ReadingPart> {
  return new Promise((resolve) => {
    const stop = readingPart.subscribe((loaded) => {
      if (!loaded) return;
      resolve(loaded);
      queueMicrotask(() => stop());
    });
  });
}
