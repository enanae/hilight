/**
 * What is asked of Wiktionary only to have it better the next time: the reader has an answer already. One at a time, when
 * the browser is idle, so that it never competes with a look-up the reader is waiting for.
 */
import { whenIdle } from '../browser-turns';
import { isOnline } from './network';

/** How long a request waits at most for the browser to be idle, and how long when it cannot tell, in ms. */
const IDLE_WAIT_MS = 5000;
const WITHOUT_IDLE_MS = 200;
/** How many wait at most: of more, those asked for first are left out (a reader who goes quickly from word to word). */
const WAITING_AT_MOST = 50;

/** Asks, and says whether the dictionary could be reached. */
type Ask = () => Promise<boolean>;

const waiting = new Map<string, Ask>();
let running = false;

/** Ask later; a request of the same key that waits already is enough. */
export function askLater(key: string, ask: Ask): void {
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
    const reached = isOnline() && (await ask().catch(() => false));
    // Out of reach, or too many requests: the rest is asked for when its words are looked up again.
    if (reached) waiting.delete(key);
    else waiting.clear();
  }
  running = false;
}
