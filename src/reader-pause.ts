/**
 * Work that can wait for a pause in the reader's presses. The answers to words looked up ahead of need (fetch-ahead,
 * the next words after the one in the word panel) arrive whenever the network brings them; what follows them (a word's
 * dictionary form learnt, and every word of that form on the page shown at its level) is real work on a slow phone,
 * and when it landed just as the reader pressed a level or Next word, the press waited for it: about 0.3 s more on a
 * phone slowed 4 times (thread "Make books load faster", 12 Dec 2026). Here it waits until no press has come for a
 * moment, and then for the browser to be idle; never longer than MAX_WAIT_MS.
 */

/** How long without a press counts as a pause. */
export const PAUSE_MS = 400;
/** The longest a task waits, for a reader who keeps pressing. */
export const MAX_WAIT_MS = 5000;

let lastPress = 0;
let firstWaiting = 0;
let timer: ReturnType<typeof setTimeout> | null = null;
const waiting: (() => void)[] = [];

try {
  const pressed = () => {
    lastPress = Date.now();
  };
  window.addEventListener('pointerdown', pressed, { capture: true, passive: true });
  window.addEventListener('keydown', pressed, { capture: true, passive: true });
} catch {
  // No window: tasks wait only for the timer.
}

/**
 * How long after a press background work (sliced jobs: the marking of a chapter, a table of forms being read) holds
 * off: the frames that answer the press, and the next press of a reader stepping on, come first (Ane, 21 Dec 2026:
 * "the actions users repeat most often are the most key to bring down to zero perceptible lag").
 */
export const MAKE_WAY_MS = 250;
/** The longest background work holds off at a time for a reader who keeps pressing, so that it is never starved. */
export const MAX_MAKE_WAY_MS = 1000;

/** When the reader last pressed a key, a finger or the mouse button (Date.now()); 0 before any press. */
export function lastPressAt(): number {
  return lastPress;
}

/**
 * For background work between two slices: resolves at once when no press came in the last MAKE_WAY_MS, else once
 * none has come for that long, or after MAX_MAKE_WAY_MS at most.
 */
export function makeWayForPresses(): Promise<void> | null {
  if (Date.now() - lastPress >= MAKE_WAY_MS) return null;
  const started = Date.now();
  return new Promise((resolve) => {
    const check = () => {
      const quietFor = Date.now() - lastPress;
      const waited = Date.now() - started;
      if (quietFor >= MAKE_WAY_MS || waited >= MAX_MAKE_WAY_MS) resolve();
      else setTimeout(check, Math.min(MAKE_WAY_MS - quietFor, MAX_MAKE_WAY_MS - waited));
    };
    setTimeout(check, MAKE_WAY_MS - (Date.now() - lastPress));
  });
}

/** Run `task` once the reader has paused (see above). */
export function whenReaderPauses(task: () => void): void {
  if (waiting.length === 0) firstWaiting = Date.now();
  waiting.push(task);
  schedule(PAUSE_MS);
}

function schedule(ms: number): void {
  if (timer !== null) return;
  timer = setTimeout(check, ms);
}

function check(): void {
  timer = null;
  const now = Date.now();
  const sincePress = now - lastPress;
  if (sincePress < PAUSE_MS && now - firstWaiting < MAX_WAIT_MS) {
    schedule(PAUSE_MS - sincePress);
    return;
  }
  const run = () => {
    for (const task of waiting.splice(0)) {
      try {
        task();
      } catch (error) {
        console.error(error);
      }
    }
  };
  if (typeof requestIdleCallback === 'function') requestIdleCallback(run, { timeout: PAUSE_MS });
  else run();
}

