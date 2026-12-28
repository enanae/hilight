/**
 * The four steps of a practised word or phrase (story P1, Choose story CH1): Recognise (pick its definition from
 * three), Remember (recall the definition), Choose (pick the word, in the form the sentence needs, from three), and
 * Produce (recall the word from its definition). A right first answer in a session moves it one step up, a wrong one
 * one step down; past Produce there is no further step, only the reader's own choice to call the word known.
 *
 * Choose is on a word's path only in languages where fair options can be found (story CH4), and never on a phrase's
 * for now (CH3): there the path goes from Remember straight to Produce, both ways.
 *
 * Where a word starts is set by the reader's level (story P8): each level
 * between Unknown and Known has a starting step, or is left out of practice.
 * Once a word has climbed into the next level's starting step, Practice moves it
 * there, one level at a time, and a miss that takes it below its own level's
 * starting step moves it one level down (levelAfterAnswer, Ane 10 Dec). With
 * that setting off, Practice only suggests the next level up (suggestion).
 *
 * Steps are numbered in their order here. They are stored under codes that never change meaning (storedStep):
 * records kept before Choose came hold 2 for Produce, and still do.
 *
 * Pure: levels and starting steps are passed in.
 */
import type { LevelConfig } from '../levels/config';
import { KNOWN, type Level } from '../types';

export const RECOGNISE = 0;
export const REMEMBER = 1;
export const CHOOSE = 2;
export const PRODUCE = 3;
export type Step = typeof RECOGNISE | typeof REMEMBER | typeof CHOOSE | typeof PRODUCE;
/** Where a level's words start in practice, or 'off': the level is not practised (names, say). */
export type StartStep = Step | 'off';

/** The steps as the reader is told them, over a card and where a level's words start (Settings, Help). */
const STEP_WORDS = [
  { do: 'Pick', doing: 'Picking', what: 'definition' },
  { do: 'Remember', doing: 'Remembering', what: 'definition' },
  { do: 'Pick', doing: 'Picking', what: 'word' },
  { do: 'Remember', doing: 'Remembering', what: 'word' },
] as const;

/** What to do on a card at `step`: "Pick the definition", "Remember the phrase". */
export function stepTask(step: Step, phrase = false): string {
  const { do: verb, what } = STEP_WORDS[step];
  return `${verb} the ${phrase && what === 'word' ? 'phrase' : what}`;
}

/** The step's name after "Learning words start with": "Picking the definition". */
export function stepName(step: Step): string {
  const { doing, what } = STEP_WORDS[step];
  return `${doing} the ${what}`;
}
/** The steps in order, all four. */
export const ALL_STEPS: readonly Step[] = [RECOGNISE, REMEMBER, CHOOSE, PRODUCE];
/** The path without Choose: a phrase's, and a word's in a language Choose can't serve yet. */
export const WITHOUT_CHOOSE: readonly Step[] = [RECOGNISE, REMEMBER, PRODUCE];

export function isStep(value: unknown): value is Step {
  return value === RECOGNISE || value === REMEMBER || value === CHOOSE || value === PRODUCE;
}

/**
 * A step's stored code, and back (the same swap both ways): Produce keeps the code 2 it had before Choose came, and
 * Choose takes 3, so records, settings and backups kept by an earlier version keep their meaning.
 */
export function storedStep(value: number): Step {
  return (value === 2 ? 3 : value === 3 ? 2 : value) as Step;
}

/** A stored starting step, as this version reads it; undefined when it is none. */
export function readStartStep(value: unknown): StartStep | undefined {
  if (value === 'off') return 'off';
  return typeof value === 'number' && isStep(value) ? storedStep(value) : undefined;
}

/** A starting step as stored. */
export function writeStartStep(step: StartStep): number | 'off' {
  return step === 'off' ? 'off' : storedStep(step);
}

/**
 * The starting steps of `count` levels between Unknown and Known, spread over
 * the four steps: 1 level: Recognise; 2: Recognise, Remember; 3: Recognise, Choose, Produce; 4: one each.
 */
export function spreadSteps(count: number): Step[] {
  if (count <= 2) return ([RECOGNISE, REMEMBER] as Step[]).slice(0, Math.max(0, count));
  return Array.from({ length: count }, (_, i) => Math.round((i * PRODUCE) / (count - 1)) as Step);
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

/** Where `step` stands on `path`: itself, or, for a step the path leaves out (Choose), the next one up. */
export function onPath(step: Step, path: readonly Step[]): number {
  const at = path.findIndex((s) => s >= step);
  return at < 0 ? path.length - 1 : at;
}

/**
 * The step after an answer on `path`, and whether a right answer was given at Produce (the word passed its last step).
 * A step the path leaves out counts as the next one up.
 */
export function stepAfter(step: Step, correct: boolean, path: readonly Step[] = ALL_STEPS): { step: Step; passed: boolean } {
  const at = onPath(step, path);
  if (!correct) return { step: path[Math.max(0, at - 1)]!, passed: false };
  if (at === path.length - 1) return { step: path[at]!, passed: true };
  return { step: path[at + 1]!, passed: false };
}

/** What the end screen offers for a word after a right answer: the next level up, Known, or nothing. */
export type Suggestion = { to: Level } | null;

/**
 * The level to suggest after a right answer that left a word at `step`
 * (`passed`: it passed Produce). Known, once it passed Produce; else the next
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
  // Past Produce, the reader is asked whether the word is known, whatever levels lie between (fix story FS1).
  if (passed) return { to: KNOWN };
  if (!next) return null;
  const start = starts.get(next.id) as Step;
  return step > own && step >= start ? { to: next.id } : null;
}

/**
 * The level an answer moves an item to, when Practice moves words between levels (Ane, 10 Dec), or null when it stays.
 * `step` is the step the answer left it at; `readyForKnown`: the answer passed Produce, on time, often enough in a row
 * (schedule.ts, readyForKnown).
 * - Up: the level the end screen would otherwise suggest (suggestion), Known only when `readyForKnown`.
 * - Down, after a miss: one practised level down when the step fell below where the item's own level starts; a Known
 *   item (practised only once Practice made it Known) goes back to the highest practised level. Never below the lowest
 *   practised level, and never from or to a level left out of practice.
 */
export function levelAfterAnswer(config: LevelConfig, starts: ReadonlyMap<Level, StartStep>, level: Level, step: Step, correct: boolean, readyForKnown: boolean): Level | null {
  if (correct) return suggestion(config, starts, level, step, readyForKnown)?.to ?? null;
  const practised = config.slice(1, -1).filter((l) => isStep(starts.get(l.id)));
  if (level === KNOWN) return practised.at(-1)?.id ?? null;
  const at = practised.findIndex((l) => l.id === level);
  if (at <= 0) return null;
  return step < (starts.get(level) as Step) ? practised[at - 1]!.id : null;
}
