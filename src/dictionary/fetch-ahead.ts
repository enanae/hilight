/**
 * Fetch-ahead: while the reader stays on a page, look up the words on screen
 * that are not known yet, a few at a time, so that a long press usually finds
 * its definition in the cache. Pure: the clock, the words, the cache check,
 * the lookup and the state of the device are passed in (fetch-ahead-page.ts
 * connects them to the page).
 *
 * The rules:
 * - Words come from `words()`, in reading order: the words on screen that
 *   the word-by-word mode stops at. A word already cached, already looked up, or not
 *   found in the dictionary earlier in this session is skipped.
 * - Then the words after the screen from `wordsAfter()`: the first words of the
 *   next chapter while the chapter's end is on screen, so that a new chapter's
 *   first words are ready when it opens (Ane's iPhone, Arabic starter, 18 Dec
 *   2026: the first word of each new chapter waited 1.7 to 5.7 s). At most
 *   `perAfter` (10) of them per still page.
 * - At most `inFlight` (2) lookups run at once, and only once the page has
 *   been still for `stillMs` (1.5 s): `moved()` (a scroll) starts the wait
 *   again. A chapter just opened has not moved: its words start after
 *   `arriveMs` (0.3 s), once its marking has settled.
 * - Nothing new starts while `conditions()` says the reader's own lookup is
 *   running (and the running fetch-ahead lookups are cancelled, so the
 *   reader's goes first), the tab is hidden, the device is offline, data
 *   saver is on, or the setting does not allow it.
 * - At most `perPage` (12) lookups per still page and `perHour` (300)
 *   requests in any hour: once an hour has passed since the oldest of them,
 *   there is room again (it was 300 in the whole session, so after an hour of
 *   reading with nothing saved, every word waited for its definition: 10 Dec
 *   2026); after a failed lookup (no connection, a slow
 *   answer, "too many requests") nothing starts for `pauseMs` (60 s).
 * - `chapterChanged()` cancels the running lookups, except those of words
 *   after the screen: they are the new chapter's words.
 */

/** found: an entry was found (and cached by the lookup); missing: no entry; failed: no connection, timeout or a refusal such as HTTP 429. */
export type LookupOutcome = 'found' | 'missing' | 'failed';

export interface FetchAheadConditions {
  /** The setting allows it on this connection (Off, On Wi-Fi, Always). */
  allowed: boolean;
  online: boolean;
  hidden: boolean;
  saveData: boolean;
  /** A lookup the reader asked for is running. */
  foreground: boolean;
}

export interface FetchAheadClock {
  now(): number;
  setTimeout(run: () => void, ms: number): unknown;
  clearTimeout(timer: unknown): void;
}

export interface FetchAheadDeps {
  clock: FetchAheadClock;
  /** The candidate words on screen, in reading order (lookup forms). */
  words(): string[];
  /** The candidate words after the screen, nearest first (the next chapter's first words at a chapter's end); none when absent. */
  wordsAfter?(): string[];
  isCached(word: string): Promise<boolean>;
  /** Look the word up; `onRequest` is called for each request it sends. */
  lookup(word: string, signal: AbortSignal, onRequest: () => void): Promise<LookupOutcome>;
  conditions(): FetchAheadConditions;
}

export interface FetchAheadOptions {
  inFlight: number;
  stillMs: number;
  /** How long after a chapter is opened its words start: the page has not moved, only its marking may still settle. */
  arriveMs: number;
  perPage: number;
  /** The most words after the screen looked up per still page. */
  perAfter: number;
  /** The most requests in any hour (Wikimedia's budget for one reader, safety epic S16). */
  perHour: number;
  pauseMs: number;
}

const HOUR_MS = 3_600_000;

export const FETCH_AHEAD_DEFAULTS: FetchAheadOptions = { inFlight: 2, stillMs: 1500, arriveMs: 300, perPage: 12, perAfter: 10, perHour: 300, pauseMs: 60_000 };

export interface FetchAheadStats {
  running: number;
  /** The most lookups that ran at once. */
  peak: number;
  startedOnPage: number;
  requests: number;
  lookups: number;
}

export interface FetchAhead {
  /** The reader scrolled or moved: wait for the page to be still again; the page's count starts again. */
  moved(): void;
  /** Another chapter: cancel the running lookups of the chapter left, then wait `arriveMs`, not `stillMs`. */
  chapterChanged(): void;
  /** The conditions or the words on screen may have changed (late-marked words, back online, the tab shown again). */
  check(): void;
  stop(): void;
  stats(): FetchAheadStats;
}

export function createFetchAhead(deps: FetchAheadDeps, options: Partial<FetchAheadOptions> = {}): FetchAhead {
  const opts = { ...FETCH_AHEAD_DEFAULTS, ...options };
  const { clock } = deps;
  /** Words cached or found: never again this session. */
  const done = new Set<string>();
  /** Words the dictionary has no entry for: never again this session. */
  const missed = new Set<string>();
  const running = new Map<string, AbortController>();
  /** The running lookups of words after the screen: a chapter change leaves them running. */
  const runningAfter = new Set<string>();
  let lastMove = clock.now();
  let pausedUntil = 0;
  let startedOnPage = 0;
  let startedAfter = 0;
  let requests = 0;
  /** When each request of the last hour was sent, oldest first. */
  const sentAt: number[] = [];
  let lookups = 0;
  let peak = 0;
  /** Counts pages, so that a cache check that ends after a move does not start a lookup for the old page. */
  let page = 0;
  let stillTimer: unknown = null;
  let pauseTimer: unknown = null;
  let pumping = false;
  let again = false;
  let stopped = false;

  function wake(timer: 'still' | 'pause', at: number): void {
    const ms = Math.max(0, at - clock.now());
    if (timer === 'still') {
      if (stillTimer !== null) clock.clearTimeout(stillTimer);
      stillTimer = clock.setTimeout(() => {
        stillTimer = null;
        check();
      }, ms);
    } else {
      if (pauseTimer !== null) clock.clearTimeout(pauseTimer);
      pauseTimer = clock.setTimeout(() => {
        pauseTimer = null;
        check();
      }, ms);
    }
  }

  function cancelRunning(keepAfter = false): void {
    for (const [word, controller] of running) {
      if (keepAfter && runningAfter.has(word)) continue;
      controller.abort();
      running.delete(word);
      runningAfter.delete(word);
    }
  }

  /** Why nothing may start now, or null. */
  function blocked(): string | null {
    if (stopped) return 'stopped';
    const c = deps.conditions();
    if (!c.allowed) return 'setting';
    if (c.saveData) return 'save-data';
    if (!c.online) return 'offline';
    if (c.hidden) return 'hidden';
    if (c.foreground) return 'foreground';
    const now = clock.now();
    if (now < pausedUntil) return 'paused';
    if (now - lastMove < opts.stillMs) return 'moving';
    while (sentAt.length > 0 && now - sentAt[0]! >= HOUR_MS) sentAt.shift();
    if (sentAt.length >= opts.perHour) {
      wake('pause', sentAt[0]! + HOUR_MS);
      return 'hour-cap';
    }
    return null;
  }

  const free = (word: string) => !done.has(word) && !missed.has(word) && !running.has(word);

  /**
   * The next word to look up, null when none is left or allowed: a word on screen and a word after it in turn, so that
   * the next chapter's first word is not left until every word of a long last screen is done.
   */
  function next(): { word: string; after: boolean } | null {
    const onScreen = startedOnPage < opts.perPage ? deps.words().find(free) : undefined;
    const after = startedAfter < opts.perAfter ? deps.wordsAfter?.().find(free) : undefined;
    if (after !== undefined && (onScreen === undefined || startedAfter < startedOnPage)) return { word: after, after: true };
    return onScreen === undefined ? null : { word: onScreen, after: false };
  }

  function start(word: string, after: boolean): void {
    const controller = new AbortController();
    running.set(word, controller);
    if (after) {
      runningAfter.add(word);
      startedAfter++;
    } else startedOnPage++;
    lookups++;
    peak = Math.max(peak, running.size);
    const onRequest = () => {
      requests++;
      sentAt.push(clock.now());
    };
    deps.lookup(word, controller.signal, onRequest).then(
      (outcome) => finish(word, controller, outcome),
      () => finish(word, controller, 'failed'),
    );
  }

  function finish(word: string, controller: AbortController, outcome: LookupOutcome): void {
    if (running.get(word) === controller) {
      running.delete(word);
      runningAfter.delete(word);
    }
    // A cancelled lookup leaves the word to be tried again.
    if (controller.signal.aborted || stopped) return;
    if (outcome === 'found') done.add(word);
    else if (outcome === 'missing') missed.add(word);
    else {
      pausedUntil = clock.now() + opts.pauseMs;
      wake('pause', pausedUntil);
    }
    check();
  }

  async function pump(): Promise<void> {
    while (running.size < opts.inFlight && blocked() === null) {
      const found = next();
      if (found === null) return;
      const { word, after } = found;
      const onPage = page;
      // Marked before the check, so that the next round does not take the same word.
      done.add(word);
      let cached = false;
      try {
        cached = await deps.isCached(word);
      } catch {
        cached = false;
      }
      if (cached) continue;
      done.delete(word);
      // The page moved, or something blocks now: the word waits for the next round.
      if (onPage !== page || blocked() !== null || running.size >= opts.inFlight || (after ? startedAfter >= opts.perAfter : startedOnPage >= opts.perPage)) return;
      start(word, after);
    }
  }

  function check(): void {
    if (stopped) return;
    if (deps.conditions().foreground && running.size > 0) cancelRunning();
    if (pumping) {
      again = true;
      return;
    }
    pumping = true;
    void (async () => {
      try {
        do {
          again = false;
          await pump();
        } while (again && !stopped);
      } finally {
        pumping = false;
      }
    })();
  }

  /** The page moved: its counts start again, and nothing starts before `at`. */
  function movedUntil(at: number): void {
    page++;
    startedOnPage = 0;
    startedAfter = 0;
    lastMove = at - opts.stillMs;
    wake('still', at);
  }

  return {
    moved() {
      movedUntil(clock.now() + opts.stillMs);
    },
    chapterChanged() {
      cancelRunning(true);
      movedUntil(clock.now() + opts.arriveMs);
    },
    check,
    stop() {
      stopped = true;
      cancelRunning();
      if (stillTimer !== null) clock.clearTimeout(stillTimer);
      if (pauseTimer !== null) clock.clearTimeout(pauseTimer);
      stillTimer = pauseTimer = null;
    },
    stats: () => ({ running: running.size, peak, startedOnPage, requests, lookups }),
  };
}

/** The connection as the browser describes it (the Network Information API), where it does. */
export interface ConnectionInfo {
  type?: string;
  effectiveType?: string;
  saveData?: boolean;
}

/** Off; On Wi-Fi (where the browser can tell); Always. */
export type FetchAheadSetting = 'off' | 'wifi' | 'always';

/** What the browser can tell about the connection: its kind (wifi, cellular), only its speed, or nothing. */
export function connectionKnowledge(connection: ConnectionInfo | undefined): 'type' | 'speed' | 'none' {
  if (connection?.type !== undefined && connection.type !== 'unknown') return 'type';
  if (connection?.effectiveType !== undefined) return 'speed';
  return 'none';
}

/** Kinds of connection that count as Wi-Fi: not paid for by the amount of data. */
const UNMETERED = new Set(['wifi', 'ethernet', 'wimax']);
const SLOW = new Set(['slow-2g', '2g', '3g']);

/**
 * Whether the setting allows fetching ahead on this connection. On Wi-Fi:
 * by the connection's kind where the browser gives it; where it gives only
 * the speed, on a fast connection; where it gives neither, as Always.
 */
export function fetchAheadAllowed(setting: FetchAheadSetting, connection: ConnectionInfo | undefined): boolean {
  if (setting === 'off') return false;
  if (setting === 'always') return true;
  switch (connectionKnowledge(connection)) {
    case 'type':
      return UNMETERED.has(connection!.type!);
    case 'speed':
      return !SLOW.has(connection!.effectiveType!);
    case 'none':
      return true;
  }
}
