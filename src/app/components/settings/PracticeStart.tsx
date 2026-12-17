/**
 * Where a level's words start in practice, or left out of practice (story P8): a joined row of the steps, on the Study
 * page and in Practice settings only (story DD10: it was also on the level's card in Marks).
 *
 * R21 C, the pick: the steps are their circles in joined cells (a quarter, a half, three quarters, full, as on the
 * cards and the end's ladder; Left out an empty dashed circle), and the sentence above ends with the chosen step's
 * circle and name. Each cell shows its step's name under the circle (F-035: readers could not name the circles alone). A small card with one of the reader's own
 * words shows what the chosen step asks (StepSample, under the rows).
 */
import type { JSX } from 'preact';
import { signal } from '@preact/signals';
import { useId } from 'preact/hooks';
import type { LevelDef } from '../../../levels/config';
import { chosenStartSteps } from '../../../practice/settings';
import { STEP_NAMES, startSteps, type Step } from '../../../practice/steps';
import type { Level } from '../../../types';
import { levels } from '../../state';
import { LevelMark } from '../LevelMark';
import { StepCircle } from '../practice/StepLadder';

export const LEFT_OUT = 'off';
const START_OPTIONS: { value: string; label: string }[] = [
  ...STEP_NAMES.map((name, step) => ({ value: String(step), label: name })),
  { value: LEFT_OUT, label: 'Left out' },
];

/** The level whose step the small card under the rows shows: the row pressed last, the first row until then. */
export const sampleLevel = signal<Level | null>(null);

/** A step's circle, or Left out's empty dashed one. */
export function StartCircle({ value, size }: { value: string; size: number }): JSX.Element {
  if (value !== LEFT_OUT) return <StepCircle step={Number(value) as Step} size={size} />;
  return (
    <svg class="step-ladder-circle" width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" focusable="false">
      <circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" stroke-width="1.75" stroke-dasharray="3 3" />
    </svg>
  );
}

export function PracticeStart({ level }: { level: LevelDef }): JSX.Element {
  const id = useId();
  const start = String(startSteps(levels.value, chosenStartSteps.value).get(level.id) ?? LEFT_OUT);
  const choose = (value: string): void => {
    sampleLevel.value = level.id;
    chosenStartSteps.value = { ...chosenStartSteps.value, [String(level.id)]: value === LEFT_OUT ? LEFT_OUT : (Number(value) as Step) };
  };
  const chosen = START_OPTIONS.find((option) => option.value === start)!;
  return (
    <div class="book-choice level-practice">
      <span id={id} class="visually-hidden">
        In practice, {level.name} words start at
      </span>
      <p class="book-switch-label" aria-hidden="true">
        {start === LEFT_OUT ? (
          <>
            In practice, <LevelMark level={level.id}>{level.name}</LevelMark> words are{' '}
            <b class="level-practice-chosen">
              <StartCircle value={start} size={16} />
              left out
            </b>
          </>
        ) : (
          <>
            In practice, <LevelMark level={level.id}>{level.name}</LevelMark> words start at{' '}
            <b class="level-practice-chosen">
              <StartCircle value={start} size={16} />
              {chosen.label}
            </b>
          </>
        )}
      </p>
      <div class="joined-row one-line-names level-practice-steps" role="group" aria-labelledby={id}>
        {START_OPTIONS.map((option) => (
          <button key={option.value} type="button" aria-pressed={option.value === start} onClick={() => choose(option.value)}>
            <StartCircle value={option.value} size={20} />
            <span class="level-practice-step-name" data-name={option.label}>
              {option.label}
            </span>
          </button>
        ))}
      </div>
      {/* Left out reaches further than practice (promise F-036): said under the row, so nothing above it moves. */}
      {start === LEFT_OUT && (
        <p class="settings-row-hint level-left-out-hint">{`${level.name} words are also left out of how much of a book you know, and a tap or click that changes a level passes over ${level.name}.`}</p>
      )}
    </div>
  );
}
