/**
 * Workers that hold hundreds of MB while they run: the Korean and Japanese language packs (Kiwi near 670 MB at its
 * peak) and a built-in voice (Supertonic about 500 MB). iOS closed the page at about 1,060 MB (14 Dec 2026), and a
 * Korean book crashed on an iPhone with both running (17 Dec 2026). So they take turns: only the worker holding the
 * turn runs. One that wants to start asks the holder to sleep, and if the holder is busy answering, waits until it
 * has finished and ended. A sleeping worker starts again when it is next asked, from what it keeps on the device.
 *
 * That holds within one tab. Several tabs have a page process, and so memory, of their own each, and a phone shows one of
 * them: a tab that goes out of sight gives its memory back (putAway), so that only the tab on screen holds much, and
 * the phone has less reason to close the others (Ane, 25 Dec 2026: Korean in one tab, another language in the next).
 */
import { isOutOfSight } from './out-of-sight';

export interface BigWorker {
  /** End the worker now unless it is answering; it starts again when next asked. */
  sleepNow(): void;
  /**
   * The page went out of sight: give the memory back as far as the worker can. Left out by a worker that is of use then,
   * as a voice is, which goes on reading aloud with the phone locked.
   */
  putAway?(): void;
  /** What the worker is, as the reader knows it; told to onTurnChange (crash-guard.ts names it after a crash). */
  readonly what?: BigWorkerKind;
}

/** A big worker as the reader knows it: a language's pack or voice, or translation on the device. */
export interface BigWorkerKind {
  kind: 'pack' | 'voice' | 'translation';
  language: string;
}

let holder: BigWorker | null = null;
let packsHeldBack: () => boolean = () => false;
let progressListener: () => void = () => {};

/**
 * Hold language packs back while `test` says so (crash-guard.ts: the visit after HiLight closed unexpectedly): a pack
 * then uses what it kept on the device, and its worker does not start.
 */
export function holdBackPacks(test: () => boolean): void {
  packsHeldBack = test;
}

/** Whether language packs are held back now (holdBackPacks). */
export const packsHeld = (): boolean => packsHeldBack();

/** Follow a language pack's progress through a book (crash-guard.ts: a visit that got further is not held back after). */
export function onPackProgress(listener: () => void): void {
  progressListener = listener;
}

/** A language pack kept another part of its split of a book on the device. */
export function packProgressed(): void {
  progressListener();
}
let turnListener: (holder: BigWorkerKind | null) => void = () => {};

/** Follow who holds the turn (crash-guard.ts keeps it, so that a page closed by iOS is known to have held it). */
export function onTurnChange(listener: (holder: BigWorkerKind | null) => void): void {
  turnListener = listener;
}

function setHolder(worker: BigWorker | null): void {
  if (holder === worker) return;
  holder = worker;
  turnListener(worker?.what ?? null);
}
let waiting: (() => void)[] = [];

if (typeof document !== 'undefined') {
  document.addEventListener('visibilitychange', () => {
    if (isOutOfSight()) holder?.putAway?.();
  });
}

/** Whether another worker waits for the turn: the holder ends as soon as it has answered. */
export const someoneWaits = (): boolean => waiting.length > 0;

/** Who holds the turn, or null when no big worker runs. */
export const turnHolder = (): BigWorker | null => holder;

/**
 * Take the turn for `worker` before it starts: ask the holder to sleep, and wait while it is still answering. The
 * holder ends once its answer is given (it checks someoneWaits), and gives the turn back with endTurn.
 */
export async function takeTurn(worker: BigWorker): Promise<void> {
  while (holder !== null && holder !== worker) {
    const busy = holder;
    busy.sleepNow();
    if (holder === busy) await new Promise<void>((resolve) => waiting.push(resolve));
  }
  setHolder(worker);
}

/** Give the turn back: the worker has ended. */
export function endTurn(worker: BigWorker): void {
  if (holder !== worker) return;
  setHolder(null);
  const woken = waiting;
  waiting = [];
  for (const wake of woken) wake();
}
