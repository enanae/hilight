/**
 * Where a level's words start in practice, or left out of practice (story P8): a joined row of the steps, on the Study
 * page and in Practice settings only (story DD10: it was also on the level's card in Marks).
 */
import type { JSX } from 'preact';
import { useId } from 'preact/hooks';
import type { LevelDef } from '../../../levels/config';
import { chosenStartSteps } from '../../../practice/settings';
import { STEP_NAMES, startSteps, type Step } from '../../../practice/steps';
import { levels } from '../../state';
import { LevelMark } from '../LevelMark';

const LEFT_OUT = 'off';
const START_OPTIONS: { value: string; label: string }[] = [
  ...STEP_NAMES.map((name, step) => ({ value: String(step), label: name })),
  { value: LEFT_OUT, label: 'Left out' },
];

export function PracticeStart({ level }: { level: LevelDef }): JSX.Element {
  const id = useId();
  const start = String(startSteps(levels.value, chosenStartSteps.value).get(level.id) ?? LEFT_OUT);
  const choose = (value: string): void => {
    chosenStartSteps.value = { ...chosenStartSteps.value, [String(level.id)]: value === LEFT_OUT ? LEFT_OUT : (Number(value) as Step) };
  };
  return (
    <div class="book-choice level-practice">
      <span id={id} class="book-switch-label">
        In practice, <LevelMark level={level.id}>{level.name}</LevelMark> words start at
      </span>
      <div class="joined-row" role="group" aria-labelledby={id}>
        {START_OPTIONS.map((option) => (
          <button key={option.value} type="button" aria-pressed={option.value === start} onClick={() => choose(option.value)}>
            <span class="cell-label">{option.label}</span>
          </button>
        ))}
      </div>
    </div>
  );
}
