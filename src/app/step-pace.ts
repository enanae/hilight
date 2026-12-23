/**
 * How quickly the reader steps from word to word, and so how far ahead the next words must be looked up for each
 * definition to be ready when its word is reached (next-words-ahead.ts). At reading pace two words ahead are enough.
 * A reader pressing Next every 120 ms outran them: five of eight words showed "Looking up…" until the reader stopped
 * (well-used Spanish reader, 22 Dec 2026), since a lookup takes a round trip or two to Wiktionary. Words ahead are as
 * many as the reader passes in one lookup's time, and one more.
 */

/** Two words ahead at reading pace (WORDS_AHEAD). */
export const FEWEST_AHEAD = 2;
/** At most this many: further on, the reader is likely to stop or turn back before reaching them. */
export const MOST_AHEAD = 6;
/** About what a lookup takes on a phone's network: one or two round trips to Wiktionary. */
const LOOKUP_MS = 700;
/** Moves closer together than this are quick presses: the next words are looked up before the word's own definition comes. */
const QUICK_MS = 600;
/** A move after a pause this long starts a new run of moves. */
const PAUSE_MS = 2500;
/** Moves the pace is taken from. */
const MOVES_KEPT = 4;

export interface StepPace {
  /** The reader moved to another word. */
  moved(now?: number): void;
  /** How many words ahead to look up now. */
  wordsAhead(now?: number): number;
  /** Whether the reader is pressing on faster than definitions come. */
  quick(now?: number): boolean;
}

export function createStepPace(): StepPace {
  const moves: number[] = [];
  /** The middle gap between the moves of this run, or null when it has fewer than two moves or has paused. */
  const gap = (now: number): number | null => {
    const last = moves[moves.length - 1];
    if (last === undefined || moves.length < 2 || now - last > PAUSE_MS) return null;
    const gaps = moves.slice(1).map((at, i) => at - moves[i]!).sort((a, b) => a - b);
    return gaps[Math.floor(gaps.length / 2)]!;
  };
  return {
    moved(now = performance.now()) {
      const last = moves[moves.length - 1];
      if (last !== undefined && now - last > PAUSE_MS) moves.length = 0;
      moves.push(now);
      if (moves.length > MOVES_KEPT + 1) moves.shift();
    },
    wordsAhead(now = performance.now()) {
      const between = gap(now);
      if (between === null) return FEWEST_AHEAD;
      return Math.min(MOST_AHEAD, Math.max(FEWEST_AHEAD, Math.ceil(LOOKUP_MS / Math.max(1, between)) + 1));
    },
    quick(now = performance.now()) {
      const between = gap(now);
      return between !== null && between < QUICK_MS;
    },
  };
}
