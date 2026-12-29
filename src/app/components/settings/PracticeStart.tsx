/**
 * What a level's words start with in practice, or that they are not practised (story P8): one written list for each
 * level, on the Practice page and in Practice settings only (story DD10: it was also on the level's card in Marks).
 * Until 28 Dec 2026 the choices were circles filled in quarters with a name under each, and readers could guess
 * neither. A small card with one of the reader's own words shows what the chosen step asks (StepSample, under the lists).
 */
import type { JSX } from 'preact';
import { signal } from '@preact/signals';
import { useId } from 'preact/hooks';
import type { LevelDef } from '../../../levels/config';
import { chosenStartSteps } from '../../../practice/settings';
import { ALL_STEPS, startSteps, stepName, type StartStep } from '../../../practice/steps';
import type { Level } from '../../../types';
import { levels } from '../../state';
import { LevelMark } from '../LevelMark';
import { PickOne, type PickOneOption } from '../PickOne';

const START_OPTIONS: readonly PickOneOption<StartStep>[] = [...ALL_STEPS.map((step) => ({ value: step, label: stepName(step) })), { value: 'off', label: 'Not in Practice' }];

/** The level whose step the small card under the lists shows: the one pressed last, the first until then. */
export const sampleLevel = signal<Level | null>(null);

export function PracticeStart({ level }: { level: LevelDef }): JSX.Element {
  const id = useId();
  const start = startSteps(levels.value, chosenStartSteps.value).get(level.id) ?? 'off';
  const choose = (value: StartStep): void => {
    sampleLevel.value = level.id;
    chosenStartSteps.value = { ...chosenStartSteps.value, [String(level.id)]: value };
  };
  return (
    <div class="book-choice level-practice">
      <p class="book-switch-label" id={id}>
        <LevelMark level={level.id}>{level.name}</LevelMark> words start with
      </p>
      <PickOne<StartStep> labelledBy={id} column class="level-practice-steps" value={start} onChange={choose} options={START_OPTIONS} />
      {/* Not practised reaches further than practice (promise F-036): said under the list, so nothing above it moves. */}
      {start === 'off' && (
        <p class="settings-row-hint level-left-out-hint">{`${level.name} words are also left out of how much of a book you know, and a tap or click that changes a level passes over ${level.name}.`}</p>
      )}
    </div>
  );
}
