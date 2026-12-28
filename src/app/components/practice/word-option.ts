/** What Practice offers beside a right answer, and the word or phrase behind it, from a dictionary entry or a saved phrase. */
import { isSavedPattern } from '../../../phrases/chunks';
import type { SavedPhrase } from '../../../phrases/store';
import { shortMeaning } from '../../../practice/choices';
import { practiceGloss } from '../../../practice/phrase-definition';
import { entryClass, PHRASE_CLASS, type ClassedOption } from '../../../practice/word-class';
import { firstListed, phraseQuoted, wordDefined, type WordBehind } from '../../../practice/wrong-answer';
import type { DictionaryEntry } from '../../../types';
import { shownForm } from '../../../vocab/shown-forms';

/** A definition to pick, and what stands behind it. */
export interface DefinitionOption extends ClassedOption {
  behind: WordBehind;
}

/** The definition a card shows for `word`, as an option; null when its entry has none. */
export function wordOption(lang: string, word: string, entry: DictionaryEntry | null): DefinitionOption | null {
  const text = entry && shortMeaning(entry, lang);
  if (!text) return null;
  return { text, wordClass: entryClass(entry), behind: { word: shownForm(lang, wordDefined(entry, word)), definition: firstListed(text) } };
}

/** A saved phrase's definition as an option; null when it has none. */
export function phraseOption(row: SavedPhrase | null | undefined, formOf: (word: string) => string): DefinitionOption | null {
  const text = practiceGloss(row, formOf);
  return row && text ? { text, wordClass: PHRASE_CLASS, behind: phraseBehind(row, text) } : null;
}

export function phraseBehind(row: SavedPhrase, gloss: string | null): WordBehind {
  return { word: row.text, definition: gloss && phraseQuoted(gloss), ...(isSavedPattern(row) && { pattern: true }) };
}
