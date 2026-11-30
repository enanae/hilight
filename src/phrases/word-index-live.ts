/**
 * The app's index from a dictionary form to the saved phrases that contain it
 * (word-index.ts), one per language, built when first asked for and built
 * again after that language's phrases are saved, changed, removed or read
 * (phrasesVersion), or after a dictionary form became known or changed.
 */
import { levelForms } from '../vocab/level-forms';
import { phraseStore, phrasesVersion } from './store';
import { buildWordIndex, type WordIndex } from './word-index';

const built = new Map<string, { version: number; index: WordIndex }>();

levelForms.subscribe((language) => built.delete(language));

/** The index of a language's saved phrases, as far as they are loaded. */
export function wordIndex(language: string): WordIndex {
  const version = phrasesVersion.peek();
  const have = built.get(language);
  if (have && have.version === version) return have.index;
  const index = buildWordIndex(phraseStore.list(language), (word) => levelForms.formOf(language, word));
  built.set(language, { version, index });
  return index;
}
