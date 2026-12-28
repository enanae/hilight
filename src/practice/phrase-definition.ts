/**
 * A saved phrase's definition as Practice shows it: without its worked examples (without-examples.ts).
 *
 * Pure.
 */
import { definitionText } from '../phrases/definition';
import type { SavedPhrase } from '../phrases/store';
import { firstGloss } from './choices';
import { withoutExamples } from './without-examples';

/** A saved phrase as its Practice definition needs it. */
type PhraseRow = Pick<SavedPhrase, 'language' | 'words' | 'definition' | 'translation'>;

/** The saved phrase's definition as Practice asks by it (Produce, Remember): without examples; null with none. */
export function practiceDefinition(row: PhraseRow | null | undefined, formOf: (word: string) => string): string | null {
  const text = definitionText(row);
  // A row kept before phrases had their words may have none: its examples are then told by their script alone.
  return row && text ? withoutExamples(text, { language: row.language, words: Array.isArray(row.words) ? row.words : [], formOf }) : null;
}

/**
 * The saved phrase's meaning as a Recognise choice: its Practice definition up to the first semicolon, as a word's is
 * (shortMeaning), so that the right one is not the one long choice, nor shows a form of its words ("with había, had done").
 */
export function practiceGloss(row: PhraseRow | null | undefined, formOf: (word: string) => string): string | null {
  const text = practiceDefinition(row, formOf);
  return text ? firstGloss(text) : null;
}
