/**
 * Help's "How practice uses your levels" (story P8), drawn as in practice-r4:
 * the reader's own levels in a row as marked in the book, and under each the
 * step a word at that level starts on in practice. Unknown is never practised
 * and Known is out of practice. Then the rules in a few lines.
 */
import type { JSX } from 'preact';
import { startSteps, stepName, type StartStep } from '../../../practice/steps';
import { chosenStartSteps, practiceMovesLevels } from '../../../practice/settings';
import { KNOWN, UNKNOWN } from '../../../types';
import { levels } from '../../state';
import { LevelMark } from '../LevelMark';

function startName(step: StartStep | undefined): string {
  return step === undefined || step === 'off' ? 'not practised' : stepName(step);
}

export function PracticeLevelsHelp(): JSX.Element {
  const config = levels.value;
  const starts = startSteps(config, chosenStartSteps.value);
  return (
    <div class="help-touch help-practice-levels">
      <h3>How practice uses your levels</h3>
      <p>Practice has up to four steps. First you pick the definition from three. Then you remember the definition yourself. After that, you pick the word that fits the sentence from three, and last you remember the word when you see the definition. The step a word starts on depends on the level it is at. With phrases, and in some languages, such as Japanese and Korean, you never pick the word from three.</p>
      <div class="help-levels-drawing" style={{ '--columns': config.length }} role="table" aria-label="The step each level starts on">
        <div role="row" class="help-levels-row">
          {config.map((level) => (
            <span key={level.id} role="columnheader" class="help-levels-cell">
              <LevelMark level={level.id}>{level.name}</LevelMark>
            </span>
          ))}
        </div>
        <div role="row" class="help-levels-row">
          {config.map((level) => (
            <span key={level.id} role="cell" class={'help-levels-cell' + (level.id === UNKNOWN || level.id === KNOWN || starts.get(level.id) === 'off' ? ' quiet' : ' step')}>
              {level.id === UNKNOWN ? 'not saved, not practised' : level.id === KNOWN ? 'not practised' : startName(starts.get(level.id))}
            </span>
          ))}
        </div>
      </div>
      <dl class="help-keys">
        <dt>Marking words while reading changes their practice step</dt>
        <dd>If you raise a word’s level while reading, practice moves it to that level’s step. Lowering it moves it back.</dd>
        {practiceMovesLevels.value ? (
          <>
            <dt>Practice moves words between levels</dt>
            <dd>When a word reaches the step of the next level, it is moved up to that level. A word you keep getting right at the last step becomes Known. If you miss a word and it drops below the step for the level it is at, it is moved down one level. You can turn this off in Settings, on the Practice page, with Let Practice move words between levels.</dd>
          </>
        ) : (
          <>
            <dt>Practice only suggests a new level</dt>
            <dd>When a word reaches the step of the next level, you are offered that level at the end of the session. After the last step, you are asked if you know the word now. Nothing changes until you choose.</dd>
          </>
        )}
        <dt>Levels you leave out of Practice</dt>
        <dd>In Settings, on the Practice page, you can choose where words at each level start in Practice. Choose Not in Practice for a level you keep for something else, such as names. That level is then shown below Known, under the heading Left out of Practice, and words at that level are not counted in how much of a book you know.</dd>
      </dl>
    </div>
  );
}
