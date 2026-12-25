/** What an import from Anki did, with its Undo. */
import type { JSX } from 'preact';
import { useState } from 'preact/hooks';
import { learningLevel, type ImportPlan } from '../../anki-import/plan';
import { KNOWN } from '../../../types';
import { KEEP_CHANGES_DAYS } from '../../../vocab/changes';
import { formatCount, joinAnd, wordsAndPhrases } from '../../format';
import { languageName, levels } from '../../state';
import { whileWorking } from '../../while-working';
import { levelName } from '../LevelMark';
import { SomeWords } from './AnkiWords';

interface Props {
  plan: ImportPlan;
  /** The words that were being learned and are Known now. */
  raised: number;
  undo(): Promise<void>;
  language: string;
}

export function AnkiImported({ plan, raised, undo, language }: Props): JSX.Element {
  const [undone, setUndone] = useState(false);
  if (undone)
    return (
      <p role="status">
        <b>The import was undone.</b> Your words are as they were before it.
      </p>
    );
  return (
    <div class="anki-exported" role="status">
      <p>
        <b>{whatCame(plan)}</b> {levelsGiven(plan, language)}
      </p>
      {raised > 0 && <p>{`${wordsAndPhrases(raised, 0)} you were learning ${raised === 1 ? 'is' : 'are'} now ${levelName(levels.value, KNOWN)}.`}</p>}
      <button type="button" class="btn btn-secondary block-button" onClick={whileWorking(() => undo().then(() => setUndone(true)))}>
        Undo the import
      </button>
      <p>{`You can also undo it later, for ${formatCount(KEEP_CHANGES_DAYS)} days: Settings, Data, Undo recent changes.`}</p>
      <SomeWords words={[...plan.words.values()]} language={language} />
    </div>
  );
}

function whatCame({ words, phrases, notes }: ImportPlan): string | null {
  const came = [wordsAndPhrases(words.size, phrases.size), notes.size === 0 ? '' : notes.size === 1 ? '1 note' : `${formatCount(notes.size)} notes`].filter(Boolean);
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
