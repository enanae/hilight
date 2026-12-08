/**
 * The three steps of a practised word or phrase (story P1): Recognise (pick
 * its meaning from three), Remember (recall the meaning), Say it (recall the
 * word from its meaning). A right first answer in a session moves it one
 * step up, a wrong one one step down; past Say it there is no further step,
 * only the reader's own choice to call the word known.
 *
 * Where a word starts is set by the reader's level (story P8): each level
 * between Unknown and Known has a starting step, or is left out of practice.
 * Practice never changes a level; it suggests the next level up once a word
 * has climbed into that level's starting step, one level at a time.
 *
 * Pure: levels and starting steps are passed in.
 */
import type { LevelConfig } from '../levels/config';
import { KNOWN, type Level } from '../types';

export const RECOGNISE = 0;
export const REMEMBER = 1;
export const SAY_IT = 2;
export type Step = typeof RECOGNISE | typeof REMEMBER | typeof SAY_IT;
/** Where a level's words start in practice, or 'off': the level is not practised (names, say). */
export type StartStep = Step | 'off';

export const STEP_NAMES = ['Recognise', 'Remember', 'Produce'] as const;

export function isStep(value: unknown): value is Step {
  return value === RECOGNISE || value === REMEMBER || value === SAY_IT;
}

export function isStartStep(value: unknown): value is StartStep {
  return value === 'off' || isStep(value);
}

/**
 * The starting steps of `count` levels between Unknown and Known, spread over
 * the three steps: 1 level: Recognise; 2: Recognise, Remember; 3: one each;
 * 4: Recognise, Remember, Remember, Say it.
 */
export function spreadSteps(count: number): Step[] {
  if (count <= 2) return ([RECOGNISE, REMEMBER] as Step[]).slice(0, Math.max(0, count));
  return Array.from({ length: count }, (_, i) => Math.round((i * SAY_IT) / (count - 1)) as Step);
}

/** Each reader level's starting step: the reader's own choice where there is one, else the spread. */
export function startSteps(config: LevelConfig, chosen: Readonly<Record<string, StartStep>>): Map<Level, StartStep> {
  const readerLevels = config.slice(1, -1);
  const spread = spreadSteps(readerLevels.length);
  return new Map(readerLevels.map((level, i) => [level.id, Object.hasOwn(chosen, String(level.id)) ? chosen[String(level.id)]! : spread[i]!]));
}

/** What a practice record says about steps: the step, and the level the word was at when it got it. */
export interface StepRecord {
  step?: Step;
  level?: number;
}

/**
 * The step a word is practised at now: its own, while it is at the level it
 * had when it got that step; the starting step of its level when the reader
 * has marked it up or down since, or it was never practised.
 */
export function stepNow(record: StepRecord | undefined, level: Level, start: Step): Step {
  return record?.step !== undefined && record.level === level ? record.step : start;
}

/** The step after an answer, and whether a right answer was given at Say it (the word passed its last step). */
export function stepAfter(step: Step, correct: boolean): { step: Step; passed: boolean } {
  if (!correct) return { step: Math.max(RECOGNISE, step - 1) as Step, passed: false };
  if (step === SAY_IT) return { step: SAY_IT, passed: true };
  return { step: (step + 1) as Step, passed: false };
}

/** How the end screen says what an answer did: "Recognise → Remember", "back to Recognise", "passed Produce". */
export function stepChangeText(before: Step, correct: boolean): string {
  if (correct) return before === SAY_IT ? 'passed Produce' : `moved from ${STEP_NAMES[before]} to ${STEP_NAMES[before + 1]}`;
  return before === RECOGNISE ? 'stays at Recognise' : `back to ${STEP_NAMES[before - 1]}`;
}

/** What the end screen offers for a word after a right answer: the next level up, Known, or nothing. */
export type Suggestion = { to: Level } | null;

/**
 * The level to suggest after a right answer that left a word at `step`
 * (`passed`: it passed Say it). Known, once it passed Say it; else the next
 * practised level up, once the word has climbed past its own level's starting
 * step and into that level's. Levels left out of practice (off the path) are
 * passed over.
 */
export function suggestion(config: LevelConfig, starts: ReadonlyMap<Level, StartStep>, level: Level, step: Step, passed: boolean): Suggestion {
  const own = starts.get(level);
  if (own === undefined || own === 'off') return null;
  const at = config.findIndex((l) => l.id === level);
  const next = config.slice(at + 1, -1).find((l) => {
    const start = starts.get(l.id);
    return start !== undefined && start !== 'off';
  });
  // Past Say it, the reader is asked whether the word is known, whatever levels lie between (fix story FS1).
  if (passed) return { to: KNOWN };
  if (!next) return null;
  const start = starts.get(next.id) as Step;
  return step > own && step >= start ? { to: next.id } : null;
}
