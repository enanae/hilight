/**
 * The Vocabulary word page's Define tab (Ane, 10 Dec, option A): every definition of the word, as the word panel's
 * Define tab lists them (wordSenses), grouped by the dictionary word they belong to and, within it, by word type.
 * bajo's own definitions come as Preposition, Adjective, Adverb and Noun; the line that says bajo is a form of bajar
 * brings bajar's definitions as a group of their own, headed by bajar. The order is the panel's, so the first
 * definition is the same on both, and choosing one never moves a group.
 */
import type { DictionaryEntry } from '../../../types';
import { wordSenses, type Sense } from '../word-panel/senses';

export interface DefineGroup {
  /** The dictionary word these are definitions of: the word itself, or the word it is a form of (bajar for bajo). */
  word: string;
  /** Whether that is the page's own word (no heading with a word's name then). */
  own: boolean;
  /** The word type, in lower case as the dictionary names it ("verb"), or ''. */
  kind: string;
  senses: Sense[];
}

/** A chosen definition and the group it is in. */
export interface ChosenSense {
  sense: Sense;
  group: DefineGroup;
}

/**
 * The definitions of `entry`, grouped. `word` is the page's word; `follows` the word its level follows
 * (vocabulary.levelWord), whose definitions come first, as in the panel.
 */
export function defineGroups(entry: DictionaryEntry | null, word: string, follows?: string): DefineGroup[] {
  if (!entry) return [];
  const own = new Set(entry.definitions.filter((d) => !d.formOf).map((d) => d.text));
  const other = entry.lemma && entry.lemma !== entry.word ? entry.lemma : null;
  const groups: DefineGroup[] = [];
  for (const sense of wordSenses(entry, undefined, [], follows)) {
    const owner = own.has(sense.text) || other === null ? entry.word : other;
    const kind = sense.partOfSpeech.toLowerCase();
    let group = groups.find((g) => g.word === owner && g.kind === kind);
    if (!group) {
      group = { word: owner, own: owner.toLowerCase() === word.toLowerCase() || owner === entry.word, kind, senses: [] };
      groups.push(group);
    }
    group.senses.push(sense);
  }
  return groups;
}

/** Every definition with its group, in the tab's order. */
export function flatSenses(groups: readonly DefineGroup[]): ChosenSense[] {
  return groups.flatMap((group) => group.senses.map((sense) => ({ sense, group })));
}

/**
 * The definition the page shows: the one a link opened it on (`shownHere`, already matched to one of the texts), else
 * the reader's pick when it is one of them, else the first.
 */
export function chosenSense(groups: readonly DefineGroup[], shownHere: string | null, picked: string | null): ChosenSense | null {
  const all = flatSenses(groups);
  return all.find((one) => one.sense.text === shownHere) ?? all.find((one) => one.sense.text === picked) ?? all[0] ?? null;
}
