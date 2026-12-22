/**
 * Waiting for the browser: for a turn, for a frame, for the page to be painted, for an idle moment. Each is written
 * once, here, with what to do where a browser lacks it: Safari has no requestIdleCallback, and a page out of sight
 * gets no frames.
 */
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

/** Whether frames come: not in a page out of sight, nor in jsdom. */
export function canWaitForFrames(): boolean {
  return typeof requestAnimationFrame === 'function' && typeof document !== 'undefined' && document.visibilityState !== 'hidden';
}

/** Resolves at the start of the next frame, or after 100 ms when no frame comes (the tab went to the background). */
export function nextFrame(): Promise<void> {
  return new Promise((resolve) => {
    const fallback = setTimeout(resolve, 100);
    requestAnimationFrame(() => {
      clearTimeout(fallback);
      resolve();
    });
  });
}

/**
 * Resolves once the browser has drawn the page as it is now: in the task after the next frame (at once where there are
 * no frames: jsdom, a hidden page). No longer than that: a note that waits here is lost if the page is left first.
 */
export async function afterFrame(): Promise<void> {
  if (!canWaitForFrames()) return;
  await nextFrame();
  await new Promise((resolve) => setTimeout(resolve, 0));
}

/** How long work that can wait does so where the browser cannot say when it is idle (Safari). */
const IDLE_FALLBACK_MS = 1000;

/**
 * Resolves when the browser has nothing else to do, or after `timeoutMs`. Where it cannot say so, after `fallbackMs`:
 * less for work that is asked for on screen, and at once (0) for work that has waited for a pause already.
 */
export function whenIdle(timeoutMs = 2000, fallbackMs = IDLE_FALLBACK_MS): Promise<void> {
  if (typeof requestIdleCallback === 'function') return new Promise((resolve) => requestIdleCallback(() => resolve(), { timeout: timeoutMs }));
  return fallbackMs === 0 ? Promise.resolve() : new Promise((resolve) => setTimeout(resolve, fallbackMs));
}
