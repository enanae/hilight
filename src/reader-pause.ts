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

