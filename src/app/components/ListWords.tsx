/**
 * The words on one of the reader's lists, each in the mark of its level, on one line under the list's name: what tells a
 * list from a level (rounds of 27 Dec 2026: readers saw that words of any level can stand on one list). The word added
 * last comes first, so that a tick is seen to have worked. An empty list keeps the line, so that a row never grows
 * under the finger that ticks it.
 */
import type { JSX } from 'preact';
import { displayLevel } from '../../levels/config';
import { phraseStore } from '../../phrases/store';
import type { Level } from '../../types';
import { shownForm } from '../../vocab/shown-forms';
import { vocabulary } from '../../vocab/vocabulary';
import { namesOf } from '../../vocab/word-count';
import type { WordList } from '../../vocab/word-lists';
import { levels } from '../state';
import { phraseIdOf } from '../warm-up';
import { LevelMark } from './LevelMark';

/** More than one line of a phone holds: what does not fit is cut off with an ellipsis. */
const MOST_SHOWN = 12;

interface ListedItem {
  text: string;
  level: Level;
}

/** An item as the reader sees it; null for a phrase deleted since, and for a word the reader ignores. */
function listedItem(lang: string, item: string): ListedItem | null {
  const id = phraseIdOf(item);
  if (id !== null) {
    const phrase = phraseStore.get(lang, id);
    return phrase ? { text: phrase.text, level: phrase.level } : null;
  }
  if (namesOf(lang)?.has(vocabulary.levelWord(lang, item))) return null;
  return { text: shownForm(lang, item), level: vocabulary.level(lang, item) };
}

export function ListWords({ lang, list }: { lang: string; list: WordList }): JSX.Element {
  const newestFirst = [...list.items].reverse();
  const shown = newestFirst.slice(0, MOST_SHOWN).flatMap((item) => listedItem(lang, item) ?? []);
  if (shown.length === 0) return <span class="list-words list-words-none">No words yet</span>;
  return (
    <span class="list-words book-lang" lang={lang} dir="auto" aria-hidden="true">
      {shown.map(({ text, level }) => (
        <LevelMark key={text} level={displayLevel(levels.value, level)}>
          {text}
        </LevelMark>
      ))}
    </span>
  );
}
