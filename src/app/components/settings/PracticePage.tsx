/** Settings → Practice: how many new words come, whether saved phrases come up, whether answers move words, and where each level's words start (FS3). */
import type { JSX } from 'preact';
import { chosenStartSteps, practiceMovesLevels, practicePhrases } from '../../../practice/settings';
import { isStep, startSteps } from '../../../practice/steps';
import { KNOWN, UNKNOWN, type Level } from '../../../types';
import { language, levels } from '../../state';
import { LevelSample } from '../LevelSample';
import { NewWordsChoice } from './NewWordsChoice';
import { BookSection, TickRow } from './parts';
import { PracticeStart, sampleLevel } from './PracticeStart';
import { StepSample } from './StepSample';
import { PLACE_NAMES } from '../../place-names';

export function PracticePage(): JSX.Element {
  return (
    <div class="book-page-body">
      <BookSection title={PLACE_NAMES.practice}>
        <PracticeSentence />
      </BookSection>
    </div>
  );
}

/**
 * Practice's choices here: how many new words come (the first, as readers looked for it), whether saved phrases come up (a yes/no, so the one tick box), and where each level's words
 * start (only here, story DD10), so a level can be kept out of practice from here. How many words a session takes is
 * chosen at its start. The levels keep their own order, so a row doesn't move from under the finger.
 */
export function PracticeSentence(): JSX.Element {
  const practisable = levels.value.filter((level) => level.id !== UNKNOWN && level.id !== KNOWN);
  return (
    <div class="practice-choices">
      <NewWordsChoice />
      <TickRow label="Include saved phrases in practice" checked={practicePhrases.value === 'mixed'} onChange={(on) => (practicePhrases.value = on ? 'mixed' : 'off')} />
      <TickRow
        label="Let Practice move words between levels"
        hint="Up after right answers, down after misses."
        sample={practiceMovesLevels.value && <MovesSample practisable={practisable} />}
        checked={practiceMovesLevels.value}
        onChange={(on) => (practiceMovesLevels.value = on)}
      />
      {practisable.map((level) => (
        <PracticeStart key={level.id} level={level} />
      ))}
      <ChosenStepSample practisable={practisable.map((level) => level.id)} />
    </div>
  );
}

/**
 * What the tick box does, drawn: "Aa" in each practised level's mark and Known's, in path order, with a two-way arrow
 * between them (style guide 2.11: a control shows what it does).
 */
function MovesSample({ practisable }: { practisable: readonly { id: Level; name: string }[] }): JSX.Element {
  const shown = [...practisable.filter((level) => isStep(startSteps(levels.value, chosenStartSteps.value).get(level.id))), { id: KNOWN as Level, name: 'Known' }];
  return (
    <span class="moves-sample" aria-hidden="true">
      {shown.map((level, i) => (
        <span key={level.id} class="moves-sample-step">
          {i > 0 && (
            <svg class="moves-sample-arrow" viewBox="0 0 20 12" width="20" height="12">
              <path d="M2 4h15m-3-3 3 3-3 3M18 8H3m3-3-3 3 3 3" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round" />
            </svg>
          )}
          <LevelSample level={level.id} />
        </span>
      ))}
    </span>
  );
}

/** The small card under the rows: what the step chosen in the row pressed last (the first row until then) asks. */
function ChosenStepSample({ practisable }: { practisable: Level[] }): JSX.Element | null {
  const lang = language.value;
  const level = sampleLevel.value !== null && practisable.includes(sampleLevel.value) ? sampleLevel.value : practisable[0];
  if (!lang || level === undefined) return null;
  const step = startSteps(levels.value, chosenStartSteps.value).get(level);
  if (step === undefined || step === 'off') return null;
  return <StepSample lang={lang} level={level} step={step} />;
}
