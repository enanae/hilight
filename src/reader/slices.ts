/**
 * Long work in slices: a list of steps run a few milliseconds at a time, with
 * the browser given the main thread between slices, so that it can draw a
 * frame and answer a tap. The work can be cancelled (a navigation made it
 * stale) or finished at once (a caller needs the result now).
 */
import { makeWayForPresses } from '../reader-pause';

/** Gives the main thread back to the browser and resolves when the work may go on. */
export type Yield = () => Promise<void>;

interface Scheduler {
  yield?: () => Promise<void>;
  postTask?: (callback: () => void, options?: { priority?: string }) => Promise<void>;
}

/**
 * The browser's way to yield: scheduler.yield where there is one (the work
 * goes on ahead of other tasks), else scheduler.postTask, else a message on
 * a MessageChannel (a new task without setTimeout's 4 ms clamp), else setTimeout.
 */
export function browserYield(): Promise<void> {
  const scheduler = (globalThis as { scheduler?: Scheduler }).scheduler;
  if (typeof scheduler?.yield === 'function') return scheduler.yield();
  if (typeof scheduler?.postTask === 'function') return scheduler.postTask(() => {}, { priority: 'user-visible' });
  if (typeof MessageChannel === 'function') {
    return new Promise((resolve) => {
      const channel = new MessageChannel();
      channel.port1.onmessage = () => {
        channel.port1.close();
        resolve();
      };
      channel.port2.postMessage(null);
    });
  }
  return new Promise((resolve) => setTimeout(resolve, 0));
}

function canWaitForFrames(): boolean {
  return typeof requestAnimationFrame === 'function' && typeof document !== 'undefined' && document.visibilityState !== 'hidden';
}

/** Resolves at the start of the next frame, or after 100 ms when no frame comes (the tab went to the background). */
function nextFrame(): Promise<void> {
  return new Promise((resolve) => {
    const fallback = setTimeout(resolve, 100);
    requestAnimationFrame(() => {
      clearTimeout(fallback);
      resolve();
    });
  });
}

/** Resolves when the browser has nothing else to do, or after `timeoutMs` (Safari has no requestIdleCallback: a timer there). */
export function whenIdle(timeoutMs = 2000): Promise<void> {
  return new Promise((resolve) => {
    if (typeof requestIdleCallback === 'function') requestIdleCallback(() => resolve(), { timeout: timeoutMs });
    else setTimeout(resolve, IDLE_FALLBACK_MS);
  });
}

/** Where there is no requestIdleCallback, how long to wait before work that can wait. */
const IDLE_FALLBACK_MS = 1000;

/** A yield that waits for the next frame: one slice per frame, for work whose cost is in the drawing it causes. */
export async function frameStep(): Promise<void> {
  if (canWaitForFrames()) await nextFrame();
  else await browserYield();
}

/**
 * Resolves once the browser has drawn the page as it is now: at the start of the frame after the
 * one that draws it, so that the drawing is over (at once where there are no frames: jsdom, a hidden page).
 */
export async function afterFrame(): Promise<void> {
  if (!canWaitForFrames()) return;
  await nextFrame();
  await nextFrame();
}

/**
 * A yield for sliced work that also leaves room for frames: browserYield between slices, but
 * once `frameMs` have passed since the last frame, the next slice waits for a frame. (A yield
 * alone lets the work go on ahead of the browser's drawing, which then comes rarely.)
 */
export function frameYield(frameMs = 40, now?: () => number): Yield {
  // Jobs on the browser's clock share when a frame was last let through: several jobs at once (a book read, a table
  // arriving, the marking) each yielding on its own clock ran their slices back to back, and frames came 150 ms apart
  // while the reader scrolled (12 Dec). Shared, the page gets a frame every frameMs whatever runs.
  const clock = now ? { now, last: now() } : sharedClock();
  return async () => {
    // Just after a press, the frames that answer it come first (reader-pause.ts). Not on a clock of the caller's own (tests).
    if (!now) await makeWayForPresses();
    if (canWaitForFrames() && clock.now() - clock.last >= frameMs) {
      await nextFrame();
      clock.last = clock.now();
      // Out of the frame's own callbacks: every job that waited for the frame would otherwise run its slice there,
      // one after another, before the frame is drawn.
      await browserYield();
    } else {
      await browserYield();
    }
  };
}

/** When a frame was last let through by any job on the browser's own clock (frameYield). */
let browserClock: { now: () => number; last: number } | null = null;
function sharedClock(): { now: () => number; last: number } {
  return (browserClock ??= { now: () => performance.now(), last: performance.now() });
}

/**
 * For a loop of background work over many small pieces (a book read word by word): `pause()` after each piece gives
 * the browser the main thread (frameYield) once `budgetMs` have run since the last turn, and costs nothing before.
 * A loop that only awaits between big pieces (a chapter) holds the page for as long as the biggest piece takes, which
 * on a phone is a stutter in the reader's scrolling (12 Dec, a long Spanish book after reopening the app).
 */
export function slicePauses(budgetMs = DEFAULT_SLICE_MS, clock?: () => number): () => Promise<void> | void {
  const now = clock ?? (() => performance.now());
  const yieldTo = frameYield(undefined, clock);
  let started = now();
  return () => {
    if (now() - started < budgetMs) return;
    return yieldTo().then(() => {
      started = now();
    });
  };
}

export interface SliceOptions {
  /** How long one slice may run, in ms. A step that starts inside the budget runs to its end. */
  budgetMs?: number;
  /** Called between slices; frameYield() when absent. */
  yieldTo?: Yield;
  now?: () => number;
  /** After each slice, with the number of steps done and the total. */
  onProgress?(done: number, total: number): void;
}

export interface SlicedJob {
  /** True once every step ran (also when the rest was run by finish), false when cancelled first. */
  readonly done: Promise<boolean>;
  /** Whether steps remain and the job was not cancelled. */
  readonly running: boolean;
  /** Run the remaining steps now, in one piece. */
  finish(): void;
  /** Drop the remaining steps. */
  cancel(): void;
}

/** A slice of 12 ms leaves room in a 50 ms task for the style and layout work the slice causes. */
export const DEFAULT_SLICE_MS = 12;

/** Run step(0) .. step(total - 1) in slices; the first slice starts after the first yield. */
export function runSliced(total: number, step: (index: number) => void, options: SliceOptions = {}): SlicedJob {
  const { budgetMs = DEFAULT_SLICE_MS, now = () => performance.now(), onProgress } = options;
  const yieldTo = options.yieldTo ?? frameYield(undefined, options.now);
  let next = 0;
  let cancelled = false;
  let settle: (completed: boolean) => void = () => {};
  const done = new Promise<boolean>((resolve) => (settle = resolve));

  const runUntil = (stop: () => boolean): void => {
    while (next < total && !cancelled && !stop()) step(next++);
  };
  const end = (): void => {
    if (next >= total && !cancelled) settle(true);
  };

  const job: SlicedJob = {
    done,
    get running() {
      return !cancelled && next < total;
    },
    finish() {
      if (!job.running) return;
      runUntil(() => false);
      onProgress?.(next, total);
      end();
    },
    cancel() {
      if (cancelled || next >= total) return;
      cancelled = true;
      settle(false);
    },
  };

  void (async () => {
    while (job.running) {
      await yieldTo();
      if (!job.running) break;
      const start = now();
      // At least one step per slice, so that a slow step cannot stop the job.
      step(next++);
      runUntil(() => now() - start >= budgetMs);
      onProgress?.(next, total);
    }
    end();
  })();
  if (total === 0) settle(true);
  return job;
}
