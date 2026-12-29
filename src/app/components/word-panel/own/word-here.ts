/** The word the reader's own panel is about, and which parts have something to say about it. */
import type { PartId } from '../../../../word-panel/parts';
import type { Area, Panel } from '../../../../word-panel/panel';
import { hasFamilies } from '../../../../families/families';
import { paradigmLanguage } from '../../../../forms/paradigms';
import { openBookWords } from '../../../book-words';
import { definition } from '../../../state';
import type { WordShown } from '../LowLine';

/** What the level buttons need: whether the word takes a level, and why where it takes none. */
export interface LevelOfWord {
  word: string;
  marks: boolean;
  noLevel: string | null;
  onStopIgnoring: (() => void) | null;
}

export interface WordHere {
  shown: WordShown;
  level: LevelOfWord;
}

/**
 * How often the word is in the open book (Ane, 27 Dec 2026), in every form where a language pack knows its dictionary form.
 * Nothing is counted here: the book's words are counted once, soon after it opens (book-words.ts), and this looks the
 * word up. Null until then, and for a name, which is in no count.
 */
export const timesHere = (): number | null => openBookWords()?.get(definition.value?.word ?? '') ?? null;

/** A part that is not here always has something to say. While the word is looked up, its definitions keep their place. */
const SAYS: Partial<Record<PartId, (shown: WordShown) => boolean>> = {
  sentence: ({ actions }) => (actions?.sentence ?? null) !== null,
  definitions: ({ senses = [], result }) => senses.length > 0 || result === null,
  inPhrase: ({ marked, expression, name }) => !name && !!(marked ?? expression),
  wordParts: ({ parts }) => !!parts,
  article: ({ facts }) => !!facts.article,
  dictionaryForm: ({ facts }) => !!(facts.base || facts.plural || facts.after),
  times: () => timesHere() !== null,
  forms: ({ lang }) => paradigmLanguage(lang) !== null,
  family: ({ lang }) => hasFamilies(lang),
};

/** The panel for this word: what has nothing to say about it leaves its place to the others in its row. */
export function saying(panel: Panel, shown: WordShown): Panel {
  const says = (id: PartId) => SAYS[id]?.(shown) ?? true;
  const of = ({ line, shown: full, rows }: Area): Area => ({
    line: line.filter(({ id }) => says(id)),
    shown: full.filter(says),
    rows: rows.map((row) => row.filter(({ id }) => says(id))).filter((row) => row.length > 0),
  });
  return { ...panel, ...of(panel), more: of(panel.more) };
}
