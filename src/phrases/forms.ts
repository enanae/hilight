/**
 * The dictionary forms of words, as far as this device knows them, for
 * recognising a saved phrase in another inflection ("no mostraban señales"
 * after "no mostraba señales" was saved: both verbs are forms of mostrar).
 *
 * A word's saved form (its span's data-word) is already its dictionary form
 * where the language's analyser gives one (Japanese, Chinese, Korean); for the
 * other languages it is the printed word, and its dictionary form becomes
 * known only from a dictionary entry: the lemma cache that the vocabulary
 * panel fills (`lemma-cache` in hilight-vocab), and every entry this session
 * reads or looks up (definition-memory.ts). Forms learned from an inflected
 * entry are added to the lemma cache, so that they are there after a reload.
 * A word whose form is not known stands for itself.
 *
 * Word levels follow the same forms (src/vocab/level-forms.ts): a level is
 * stored on a word's dictionary form, and formsOf() names the printed forms
 * that show it.
 */
import { onRemembered } from '../dictionary/definition-memory';
import { getLemmas, putLemmas } from '../vocab/db';
import type { DictionaryEntry } from '../types';

export interface FormStore {
  /** The word's dictionary form, or the word itself when it is not known. */
  formOf(language: string, word: string): string;
  /** The words known to have this dictionary form (not the form itself), in the order they became known. */
  formsOf(language: string, form: string): string[];
  /** Store the word's known dictionary form in the lemma cache, so that it is known after a reload. */
  keep(language: string, word: string): void;
  /** Read the language's cached forms (once; a failed read counts as none). */
  load(language: string): Promise<void>;
  /** Record a word's dictionary form; `keep` also stores it in the lemma cache. Listeners hear of it when it is new. */
  learn(language: string, word: string, form: string, keep?: boolean): void;
  /** Hear of words whose form became known or changed, per language. Returns a function that stops listening. */
  subscribe(listener: (language: string, words: string[]) => void): () => void;
}

export function createFormStore({
  read = (language) => getLemmas(language),
  write = (language, lemmas) => putLemmas(language, lemmas),
}: { read?: (language: string) => Promise<Map<string, string | null>>; write?: (language: string, lemmas: Map<string, string | null>) => Promise<void> } = {}): FormStore {
  const forms = new Map<string, Map<string, string>>();
  /** Per language: each dictionary form's words, the reverse of `forms`. */
  const reverse = new Map<string, Map<string, Set<string>>>();
  /** Per language: the words whose form has been written to the lemma cache by keep() or learn(). */
  const kept = new Map<string, Set<string>>();
  const loading = new Map<string, Promise<void>>();
  const listeners = new Set<(language: string, words: string[]) => void>();

  const of = (language: string) => {
    let map = forms.get(language);
    if (!map) forms.set(language, (map = new Map()));
    return map;
  };
  const reverseOf = (language: string) => {
    let map = reverse.get(language);
    if (!map) reverse.set(language, (map = new Map()));
    return map;
  };
  const keptOf = (language: string) => {
    let set = kept.get(language);
    if (!set) kept.set(language, (set = new Set()));
    return set;
  };
  /** Record word -> form (the word itself: no form) in both directions. */
  const link = (language: string, word: string, form: string) => {
    const map = of(language);
    const back = reverseOf(language);
    const old = map.get(word);
    if (old !== undefined) back.get(old)?.delete(word);
    if (form === word) map.delete(word);
    else {
      map.set(word, form);
      let words = back.get(form);
      if (!words) back.set(form, (words = new Set()));
      words.add(word);
    }
  };
  const notify = (language: string, words: string[]) => {
    if (words.length > 0) for (const listener of [...listeners]) listener(language, words);
  };

  return {
    formOf: (language, word) => forms.get(language)?.get(word) ?? word,

    formsOf: (language, form) => [...(reverse.get(language)?.get(form) ?? [])],

    keep(language, word) {
      const form = forms.get(language)?.get(word);
      const done = keptOf(language);
      if (form === undefined || done.has(word)) return;
      done.add(word);
      Promise.resolve()
        .then(() => write(language, new Map([[word, form]])))
        .catch(() => done.delete(word));
    },

    load(language) {
      let pending = loading.get(language);
      if (!pending) {
        pending = Promise.resolve(language).then(read).then(
          (lemmas) => {
            const map = of(language);
            const changed: string[] = [];
            for (const [word, lemma] of lemmas) {
              // A form learned this session meanwhile is newer than the cache's.
              if (lemma && lemma !== word && !map.has(word)) {
                link(language, word, lemma);
                keptOf(language).add(word);
                changed.push(word);
              }
            }
            notify(language, changed);
          },
          () => {},
        );
        loading.set(language, pending);
      }
      return pending;
    },

    learn(language, word, form, keep = false) {
      const map = of(language);
      if ((map.get(word) ?? word) === form) return;
      link(language, word, form);
      keptOf(language).delete(word);
      if (keep) {
        keptOf(language).add(word);
        Promise.resolve()
          .then(() => write(language, new Map([[word, form]])))
          .catch(() => keptOf(language).delete(word));
      }
      notify(language, [word]);
    },

    subscribe(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
  };
}

/** The dictionary form an entry gives for the word it was asked for: its lemma for an inflected form, else the form it was found under. */
export function entryForm(word: string, entry: DictionaryEntry): string {
  return entry.lemma ?? entry.word ?? word;
}

/**
 * The dictionary forms an entry offers for the word, first the one its level
 * follows (entryForm), then those of its other form-of lines ("dragen": the
 * noun drage, then the verb dra). A sense the word has as itself is offered
 * only when it comes first.
 */
export function entryForms(word: string, entry: DictionaryEntry): string[] {
  const offered = [entryForm(word, entry)];
  for (const definition of entry.definitions) {
    if (definition.formOf && definition.lemma && !offered.includes(definition.lemma)) offered.push(definition.lemma);
  }
  return offered;
}

export const forms: FormStore = createFormStore();

onRemembered((language, word, entry) => {
  // An inflected form's lemma is kept (the lemma cache holds the same answer, see lemmaOf in wiktionary.ts).
  forms.learn(language, word, entryForm(word, entry), entry.lemma !== undefined && entry.word === word);
});
