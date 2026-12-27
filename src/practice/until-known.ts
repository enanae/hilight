/**
 * How many more right answers a word or phrase needs until it is Known: one for each step left on its path to Produce
 * (steps.ts), and at Produce the right answers in a row it still takes there (schedule.ts, PASSES_FOR_KNOWN).
 *
 * Counted for answers given when the word is due: an early one moves its step but proves no memory yet. Never less than
 * one, as only a right answer makes a word Known.
 *
 * Pure.
 */
import { PASSES_FOR_KNOWN } from './schedule';
import { ALL_STEPS, onPath, type Step } from './steps';

export function rightAnswersUntilKnown(step: Step, passes: number, path: readonly Step[] = ALL_STEPS): number {
  const stepsLeft = path.length - 1 - onPath(step, path);
  return stepsLeft + Math.max(1, PASSES_FOR_KNOWN - passes);
}

/** How many right answers it takes from the first step of `path` until Known. */
export function rightAnswersFromTheStart(path: readonly Step[]): number {
  return rightAnswersUntilKnown(path[0]!, 0, path);
}
