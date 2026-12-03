/**
 * Where a level's words start in practice, or not practised at all (story P8): one ink pill, the same on the
 * level's card in Marks and in Practice settings (fix story FS3).
 */
import type { ComponentChildren, JSX } from 'preact';
import type { LevelDef } from '../../../levels/config';
import { chosenStartSteps } from '../../../practice/settings';
import { STEP_NAMES, startSteps, type Step } from '../../../practice/steps';
import { levels } from '../../state';
import { InkPill } from './InkPill';

const START_OPTIONS: { value: string; label: string }[] = [
  ...STEP_NAMES.map((name, step) => ({ value: String(step), label: name })),
  { value: 'off', label: 'Not practised' },
];

/** `lead`: the words before the pill ("In practice, starts at" on a level's card). */
export function PracticeStart({ level, lead }: { level: LevelDef; lead: ComponentChildren }): JSX.Element {
  const start = startSteps(levels.value, chosenStartSteps.value).get(level.id) ?? 'off';
  return (
    <p class="ink-sentence-text level-practice">
      {lead}{' '}
      <InkPill
        name={`${level.name} in practice`}
        question="Where do these words start in practice?"
        options={START_OPTIONS}
        value={String(start)}
        onChange={(value) => (chosenStartSteps.value = { ...chosenStartSteps.value, [String(level.id)]: value === 'off' ? 'off' : (Number(value) as Step) })}
      />
    </p>
  );
}
