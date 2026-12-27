import { describe, expect, it } from 'vitest';
import { answerAtStep, DAY_MS, PASSES_FOR_KNOWN, readyForKnown, type PracticeRecord } from '../src/practice/schedule';
import { ALL_STEPS, CHOOSE, PRODUCE, RECOGNISE, REMEMBER, stepAfter, WITHOUT_CHOOSE, type Step } from '../src/practice/steps';
import { rightAnswersFromTheStart, rightAnswersUntilKnown } from '../src/practice/until-known';

/** How many right answers, each given when the word is due, it takes in fact. */
function answersItTakes(step: Step, path: readonly Step[]): number {
  let record: PracticeRecord = { box: 0, due: 0, step, level: 1 };
  let count = 0;
  while (!readyForKnown(record)) {
    const { step: next, passed } = stepAfter(record.step!, true, path);
    record = answerAtStep(record, true, record.due + DAY_MS, next, 1, passed);
    count++;
  }
  return count;
}

describe('how many right answers are left until a word is Known', () => {
  it.each([
    ['all four steps', ALL_STEPS],
    ['the path without Choose', WITHOUT_CHOOSE],
  ])('is what it takes in fact on %s', (_, path) => {
    for (const step of path) expect(rightAnswersUntilKnown(step, 0, path)).toBe(answersItTakes(step, path));
  });

  it('counts a step the path leaves out as the next one up', () => {
    expect(rightAnswersUntilKnown(CHOOSE, 0, WITHOUT_CHOOSE)).toBe(answersItTakes(CHOOSE, WITHOUT_CHOOSE));
  });

  it('counts the right answers given at Produce, and never says nought', () => {
    expect(rightAnswersUntilKnown(PRODUCE, 1)).toBe(PASSES_FOR_KNOWN - 1);
    expect(rightAnswersUntilKnown(PRODUCE, PASSES_FOR_KNOWN)).toBe(1);
    expect(rightAnswersUntilKnown(RECOGNISE, 0)).toBe(6);
    expect(rightAnswersUntilKnown(REMEMBER, 0)).toBe(5);
  });

  it('counts them all from the start', () => {
    expect(rightAnswersFromTheStart(ALL_STEPS)).toBe(6);
    expect(rightAnswersFromTheStart(WITHOUT_CHOOSE)).toBe(5);
  });
});
