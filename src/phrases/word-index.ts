/**
 * Which saved phrases contain a word: an index from a dictionary form (the
 * form a word's level follows, src/vocab/level-forms.ts) to the saved phrases,
 * and the variants kept with them (variants.ts), that hold a word of that form.
 * Built from the phrase rows and kept up to date: the app's index
 * (`phrasesWithWord`) is built again for a language after its phrases are
 * saved, changed or removed, or after dictionary forms became known or changed.
 */
import type { SavedPhrase } from './db';

/** One place a dictionary form occurs: in a phrase's own words (`variant` absent) or in one of its variants. */
export interface IndexEntry {
  id: string;
  /** The word's place among the phrase's words, or among the variant's. */
  place: number;
  /** The variant's place among the phrase's variants, when the word is in a variant. */
  variant?: number;
}

export type WordIndex = ReadonlyMap<string, readonly IndexEntry[]>;

/**
 * The index of these phrases: each dictionary form to its places, the
 * phrases in the order given (the first place of a form in each phrase or
 * variant only).
 */
export function buildWordIndex(phrases: readonly SavedPhrase[], formOf: (word: string) => string): WordIndex {
  const index = new Map<string, IndexEntry[]>();
  const add = (form: string, entry: IndexEntry) => {
    const list = index.get(form);
    if (list) list.push(entry);
    else index.set(form, [entry]);
  };
  for (const phrase of phrases) {
    const seen = new Set<string>();
    phrase.words.forEach((word, place) => {
      const form = formOf(word);
      if (seen.has(form)) return;
      seen.add(form);
      add(form, { id: phrase.id, place });
    });
    phrase.variants?.forEach((variant, at) => {
      const inVariant = new Set<string>();
      variant.forms.forEach((form, place) => {
        // A form already found in the phrase's own words, or earlier in this variant, is listed once for each.
        if (inVariant.has(form) || seen.has(form)) return;
        inVariant.add(form);
        add(form, { id: phrase.id, place, variant: at });
      });
    });
  }
  return index;
}

/** The ids of the saved phrases holding the form, each once, in the index's order. */
export function phrasesOfForm(index: WordIndex, form: string): string[] {
  return [...new Set((index.get(form) ?? []).map((entry) => entry.id))];
}
