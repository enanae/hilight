/**
 * A practice session under way, as the round draws it, what Previous takes back, and how a session is kept while it is
 * left halfway (src/practice/paused.ts).
 */
import type { Readiness } from '../../../practice/ahead';
import type { PausedRun } from '../../../practice/paused';
import type { PracticeRecord, Session } from '../../../practice/schedule';
import type { Step } from '../../../practice/steps';
import type { RecordsKey } from '../../../practice/store';
import type { Level } from '../../../types';
import type { Source } from './StartChoice';
import type { GivenAnswer } from './StepCard';

/** A session under way, and what the end screen needs from it. */
export interface Run {
  session: Session;
  source: Source;
  /** Where it was started: a chapter's end, or the menu. */
  from: 'book' | 'menu';
  /** Each item's level when the session took it. */
  levels: Map<string, Level>;
  /** The step each answered card was shown at, in the order of session.log. */
  shownSteps: Step[];
  /** Each item's first answer: the step it was given at. */
  firstSteps: Map<string, Step>;
  /** How many times in a row each item had been right at Produce before its first answer (schedule.ts, passes). */
  firstPasses: Map<string, number>;
  /** What the reader knew of the pages ahead when it started, when there are pages ahead. */
  before: Readiness | null;
  /** The items whose level an answer moved (levelAfterAnswer), and the level it moved them to. */
  moved: Map<string, Level>;
}

/** A step of the session that Previous takes back: the run before it, and the record its answer replaced. */
export interface Undo {
  run: Run;
  record: { item: string; key: RecordsKey | undefined; before: PracticeRecord | undefined } | null;
  /** The level the answer moved the item from, to put back. */
  level?: Level;
  /** How the card was answered, shown again when Previous goes back to it; none after a skip. */
  given?: GivenAnswer;
}

/** What `run` keeps of an item's first answer: the step it was given at, and the passes in the record it replaced. */
export function firstAnswer(run: Run, item: string, step: Step, before: PracticeRecord | undefined): Pick<Run, 'firstSteps' | 'firstPasses'> {
  return { firstSteps: new Map(run.firstSteps).set(item, step), firstPasses: new Map(run.firstPasses).set(item, before?.passes ?? 0) };
}

/** The run as it is kept when left halfway: plain data only. */
export function toPaused(run: Run, at: number): PausedRun {
  return {
    session: run.session,
    source: run.source,
    from: run.from,
    levels: [...run.levels],
    shownSteps: run.shownSteps,
    firstSteps: [...run.firstSteps],
    firstPasses: [...run.firstPasses],
    before: run.before,
    moved: [...run.moved],
    at,
  };
}

/** The run a kept one goes on as. */
export function fromPaused(kept: PausedRun): Run {
  return {
    session: kept.session,
    source: kept.source as Source,
    from: kept.from,
    levels: new Map(kept.levels as [string, Level][]),
    shownSteps: kept.shownSteps as Step[],
    firstSteps: new Map(kept.firstSteps as [string, Step][]),
    firstPasses: new Map(kept.firstPasses ?? []),
    before: (kept.before as Readiness | null) ?? null,
    moved: new Map((kept.moved ?? []) as [string, Level][]),
  };
}
