/**
 * A short list of words looked up before the reader asks for them, in the order given, a few at a time. The list is
 * replaced as the reader goes on (`want`): the words nearest come first, a word no longer wanted is not started, and a
 * word already looked up, cached, or running is never asked for twice. Pure: the lookup, the cache check and the state
 * of the device are passed in (sort-ahead.ts connects them to Sort).
 *
 * The rules, gentle on Wiktionary and on the card the reader is looking at:
 * - At most `inFlight` lookups run at once.
 * - Nothing new starts while `conditions()` says the reader's own lookup is running (it goes first, and a lookup of
 *   the same word joins the one on its way: shared-lookups.ts), or the device may not look ahead (the setting, data
 *   saver, offline, a hidden tab). `check()` starts again once that changes.
 * - After a failed lookup (no connection, a slow answer, "too many requests") nothing starts for `pauseMs`, and that
 *   word is not asked for again by this queue.
 */
import type { FetchAheadClock, LookupOutcome } from './fetch-ahead';

export interface LookAheadDeps {
  clock: FetchAheadClock;
  isCached(word: string): Promise<boolean>;
  lookup(word: string): Promise<LookupOutcome>;
  /** Whether a lookup may start now: the device may look ahead and no lookup the reader asked for is running. */
  mayStart(): boolean;
}

export interface LookAheadOptions {
  inFlight: number;
  pauseMs: number;
}

export const LOOK_AHEAD_DEFAULTS: LookAheadOptions = { inFlight: 2, pauseMs: 30_000 };

export interface LookAhead {
  /** The words wanted now, nearest first; replaces the list before. */
  want(words: readonly string[]): void;
  /** Conditions may have changed: start what may start. */
  check(): void;
  stop(): void;
  stats(): { running: number; peak: number; lookups: number };
}

export function createLookAhead(deps: LookAheadDeps, options: Partial<LookAheadOptions> = {}): LookAhead {
  const { inFlight, pauseMs } = { ...LOOK_AHEAD_DEFAULTS, ...options };
  let wanted: readonly string[] = [];
  /** Words looked up, cached, running or given up on: never asked for again. */
  const handled = new Set<string>();
  let running = 0;
  let peak = 0;
  let lookups = 0;
  let pausedUntil = 0;
  let pauseTimer: unknown = null;
  let stopped = false;

  function pause(): void {
    pausedUntil = deps.clock.now() + pauseMs;
    if (pauseTimer !== null) deps.clock.clearTimeout(pauseTimer);
    pauseTimer = deps.clock.setTimeout(() => {
      pauseTimer = null;
      check();
    }, pauseMs);
  }

  async function run(word: string): Promise<void> {
    running++;
    peak = Math.max(peak, running);
    try {
      if (await deps.isCached(word).catch(() => false)) return;
      // Conditions may have changed while the cache was read.
      if (stopped || !wanted.includes(word) || !deps.mayStart()) {
        handled.delete(word);
        return;
      }
      lookups++;
      const outcome = await deps.lookup(word).catch((): LookupOutcome => 'failed');
      if (outcome === 'failed') pause();
    } finally {
      running--;
      check();
    }
  }

  function check(): void {
    if (stopped || deps.clock.now() < pausedUntil) return;
    for (const word of wanted) {
      if (running >= inFlight || !deps.mayStart()) return;
      if (handled.has(word)) continue;
      handled.add(word);
      void run(word);
    }
  }

  return {
    want(words) {
      wanted = [...words];
      check();
    },
    check,
    stop() {
      stopped = true;
      wanted = [];
      if (pauseTimer !== null) deps.clock.clearTimeout(pauseTimer);
    },
    stats: () => ({ running, peak, lookups }),
  };
}
