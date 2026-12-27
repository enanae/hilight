/**
 * A practice session left halfway (R16 P1): kept when the reader closes practice or the page with cards still to
 * come, so that practice can go on where it stopped. One per language, in localStorage:
 *
 *   hilight-practice-paused: { "<language>": { ...the run, "at": <ms when last answered> } }
 *
 * A session left longer than KEEP_MS is dropped: by then the schedule has moved on and a new session fits better.
 */
import { readStored, writeStored } from '../storage';
import type { Session } from './schedule';
import { storedStep } from './steps';

export const PAUSED_KEY = 'hilight-practice-paused';

/** How long a session left halfway can be gone back to. */
export const KEEP_MS = 24 * 60 * 60 * 1000;

/** A session as kept: plain data only. */
export interface PausedRun {
  session: Session;
  source: string;
  from: 'book' | 'menu';
  levels: [string, number][];
  shownSteps: number[];
  firstSteps: [string, number][];
  /** How often in a row each item had been right at Produce before its first answer; absent in runs kept before. */
  firstPasses?: [string, number][];
  before: unknown;
  /** The items whose level an answer moved, and the level it moved them to; absent in runs kept before. */
  moved?: [string, number][];
  /** When it was last answered. */
  at: number;
}

function readAll(): Record<string, PausedRun> {
  try {
    const all = JSON.parse(readStored(PAUSED_KEY) ?? '{}');
    return typeof all === 'object' && all !== null && !Array.isArray(all) ? all : {};
  } catch {
    return {};
  }
}

function isPaused(value: unknown): value is PausedRun {
  const run = value as PausedRun | null;
  return (
    typeof run === 'object' && run !== null && Number.isFinite(run.at) && Array.isArray(run.session?.queue) && Array.isArray(run.session?.answered) && Array.isArray(run.session?.log) && Array.isArray(run.levels)
  );
}

/** The session left halfway in `lang`, when there is one with cards still to come and it is recent enough. */
export function pausedRun(lang: string, now: number): PausedRun | null {
  const run = readAll()[lang];
  if (!isPaused(run) || run.session.queue.length === 0 || now - run.at > KEEP_MS) return null;
  return withSteps(run);
}

/** Keep `run` as the session left halfway in `lang`. */
export function keepPaused(lang: string, run: PausedRun): void {
  writeStored(PAUSED_KEY, JSON.stringify({ ...readAll(), [lang]: withSteps(run) }));
}

/** A run with its steps turned to or from their stored codes (steps.ts, storedStep: the same swap both ways). */
function withSteps(run: PausedRun): PausedRun {
  const turn = (code: number): number => storedStep(code);
  return {
    ...run,
    shownSteps: (run.shownSteps ?? []).map(turn),
    firstSteps: (run.firstSteps ?? []).map(([item, step]) => [item, turn(step)]),
  };
}

/** Forget the session left halfway in `lang` (finished, or a new one started). */
export function forgetPaused(lang: string): void {
  const all = readAll();
  if (!(lang in all)) return;
  delete all[lang];
  writeStored(PAUSED_KEY, JSON.stringify(all));
}

/** How far the session got: the items answered at least once, out of all its items. */
export function progressOf(run: Pick<PausedRun, 'session'>): { done: number; total: number } {
  const done = run.session.answered.length;
  const left = new Set(run.session.queue.filter((item) => !run.session.answered.includes(item))).size;
  return { done, total: done + left };
}
