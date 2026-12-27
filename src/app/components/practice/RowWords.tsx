/**
 * Words and phrases of a round, each in the mark of its level, so that the reader sees what a row or a button will give
 * (TP5): under the rows of Practice's start, and on "Practise 5 more" at its end.
 */
import type { JSX } from 'preact';
import { displayLevel } from '../../../levels/config';
import { phraseStore } from '../../../phrases/store';
import { shownForm } from '../../../vocab/shown-forms';
import { vocabulary } from '../../../vocab/vocabulary';
import { levels } from '../../state';
import { phraseIdOf } from '../../warm-up';
import { LevelMark } from '../LevelMark';

interface Props {
  lang: string;
  items: readonly string[];
  /** At most this many are shown, and "…" after them when there are more. */
  most: number;
}

function MarkedItem({ lang, item }: { lang: string; item: string }): JSX.Element {
  const id = phraseIdOf(item);
  const phrase = id === null ? undefined : phraseStore.get(lang, id);
  const level = displayLevel(levels.value, phrase ? phrase.level : vocabulary.level(lang, item));
  return <LevelMark level={level}>{phrase ? phrase.text : shownForm(lang, item)}</LevelMark>;
}

export function RowWords({ lang, items, most }: Props): JSX.Element {
  const shown = items.slice(0, most);
  return (
    <span class="practice-source-samples book-lang" lang={lang} aria-hidden="true">
      {shown.map((item, i) => (
        // The "…" stays beside the last word: alone on a line of its own it looked like a word left out.
        <span key={item} class={phraseIdOf(item) === null ? 'practice-source-sample' : 'practice-source-sample phrase'}>
          <MarkedItem lang={lang} item={item} />
          {i === most - 1 && items.length > most && <span class="practice-source-more"> …</span>}
        </span>
      ))}
    </span>
  );
}
