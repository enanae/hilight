/** What an import from Anki did, with its Undo. */
import type { JSX } from 'preact';
import { useState } from 'preact/hooks';
import { learningLevel, type ImportPlan, type WordAtLevel } from '../../anki-import/plan';
import { KNOWN } from '../../../types';
import { KEEP_CHANGES_DAYS } from '../../../vocab/changes';
import { formatCount, joinAnd, wordsAndPhrases } from '../../format';
import { languageName, levels } from '../../state';
import { whileWorking } from '../../while-working';
import { levelName } from '../LevelMark';
import { AllWords, SomeWords } from './AnkiWords';
import { StepShown } from './StepShown';

interface Props {
  plan: ImportPlan;
  /** The words that were being learned and are Known now. */
  raised: readonly WordAtLevel[];
  undo(): Promise<void>;
  language: string;
}

export function AnkiImported({ plan, raised, undo, language }: Props): JSX.Element {
  const [undone, setUndone] = useState(false);
  if (undone)
    return (
      <StepShown key="undone">
        <p>
          <b>The import was undone.</b> Your words are as they were before it.
        </p>
      </StepShown>
    );
  return (
    <StepShown key="imported" class="anki-exported">
      {whatCame(plan) && (
        <p>
          <b>{whatCame(plan)}</b> {levelsGiven(plan, language)}
        </p>
      )}
      {raised.length > 0 && (
        <p>
          <b>{`${wordsAndPhrases(raised.length, 0)} you were learning ${raised.length === 1 ? 'is' : 'are'} now ${levelName(levels.value, KNOWN)}.`}</b>
        </p>
      )}
      <AllWords words={raised} language={language} />
      <button type="button" class="btn btn-secondary block-button" onClick={whileWorking(() => undo().then(() => setUndone(true)))}>
        Undo the import
      </button>
      <p>{`You can also undo it later, for ${formatCount(KEEP_CHANGES_DAYS)} days: Settings, Data, Undo recent changes.`}</p>
      <SomeWords words={[...plan.words.values()]} language={language} />
    </StepShown>
  );
}

function whatCame({ words, phrases, notes }: ImportPlan): string | null {
  const came = [wordsAndPhrases(words.size, 0), wordsAndPhrases(0, phrases.size), notes.size === 0 ? '' : notes.size === 1 ? '1 note' : `${formatCount(notes.size)} notes`].filter(Boolean);
  return came.length > 0 ? `${joinAnd(came)} imported.` : null;
}

function levelsGiven({ words, phrases }: ImportPlan, language: string): string {
  const given = [...words.values(), ...phrases.values()].map(({ level }) => level);
  if (given.length === 0) return '';
  const known = given.filter((level) => level === KNOWN).length;
  const at = [
    { count: known, name: levelName(levels.value, KNOWN) },
    { count: given.length - known, name: levelName(levels.value, learningLevel()) },
  ].filter(({ count }) => count > 0);
  return `${joinAnd(at.map(({ count, name }) => `${formatCount(count)} ${name}`))}, in all your ${languageName(language)} books.`;
}
