/** What Practice offers beside a right answer, and the word or phrase behind it, from a dictionary entry or a saved phrase. */
import { isSavedPattern } from '../../../phrases/chunks';
import type { SavedPhrase } from '../../../phrases/store';
import { shortMeaning } from '../../../practice/choices';
import { practiceGloss } from '../../../practice/phrase-definition';
import { entryClass, PATTERN_CLASS, PHRASE_CLASS, type WordClass } from '../../../practice/word-class';
import { firstListed, phraseBehind, wordDefined, type DefinitionOption } from '../../../practice/wrong-answer';
import type { DictionaryEntry } from '../../../types';
import { shownForm } from '../../../vocab/shown-forms';

/** The definition a card shows for `word`, as an option; none when its entry has none. */
export function wordOption(lang: string, word: string, entry: DictionaryEntry | null): DefinitionOption[] {
  const text = entry && shortMeaning(entry, lang);
  return text ? [{ text, wordClass: entryClass(entry), behind: { word: shownForm(lang, wordDefined(entry, word)), definition: firstListed(text) } }] : [];
}

export const phraseClass = (row: SavedPhrase): WordClass => (isSavedPattern(row) ? PATTERN_CLASS : PHRASE_CLASS);

/** A saved phrase's definition as an option beside others of its kind; none while it has no definition. */
export function phraseOption(row: SavedPhrase, formOf: (word: string) => string): DefinitionOption[] {
  const text = practiceGloss(row, formOf);
  const wordClass = phraseClass(row);
  return text ? [{ text, wordClass, behind: phraseBehind(row.text, text, wordClass) }] : [];
}
