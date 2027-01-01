/**
 * What is asked of Wiktionary only to have it better the next time: the reader has an answer already. One at a time, when
 * the browser is idle, so that it never competes with a look-up the reader is waiting for.
 */
import { whenIdle } from '../browser-turns';

/** How long a request waits at most for the browser to be idle, and how long when it cannot tell, in ms. */
const IDLE_WAIT_MS = 5000;
const WITHOUT_IDLE_MS = 200;
/** How many wait at most: of more, those asked for first are left out (a reader who goes quickly from word to word). */
const WAITING_AT_MOST = 50;

const waiting = new Map<string, () => Promise<unknown>>();
let running = false;

/** Ask later; a request of the same key that waits already is enough. */
export function askLater(key: string, ask: () => Promise<unknown>): void {
  if (waiting.has(key)) return;
  waiting.set(key, ask);
  if (waiting.size > WAITING_AT_MOST) waiting.delete(waiting.keys().next().value!);
  if (!running) void askNext();
}

async function askNext(): Promise<void> {
  running = true;
  while (waiting.size > 0) {
    await whenIdle(IDLE_WAIT_MS, WITHOUT_IDLE_MS);
    const [key, ask] = waiting.entries().next().value!;
    await ask().catch(() => {});
    waiting.delete(key);
  }
  running = false;
}
