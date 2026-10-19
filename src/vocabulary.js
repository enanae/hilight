/**
 * The one owner of changes to word knowledge levels. It writes each change
 * to the store and sends one "change" event, which the page, the vocabulary
 * panel and the counts listen to.
 */
import { setLevel, deleteAllWords, deleteWordsList, importVocab } from './vocab-store.js';

export const LEVEL_UNKNOWN = 0;
export const LEVEL_LEARNING = 1;
export const LEVEL_KNOWN = 2;

class Vocabulary extends EventTarget {
  async set(language, word, level) {
    await setLevel(language, word, level);
    this.#changed(language, [{ word, level }]);
  }

  /** Set several levels; entries are [{ word, level }]. */
  async setMany(language, entries) {
    await Promise.all(entries.map(e => setLevel(language, e.word, e.level)));
    this.#changed(language, entries);
  }

  /** Forget every saved word of a language; returns the rows for undo. */
  async forgetAll(language) {
    const deleted = await deleteAllWords(language);
    this.#changed(language, deleted.map(e => ({ word: e.word, level: LEVEL_UNKNOWN })));
    return deleted;
  }

  /** Forget the given words; returns the rows that existed, for undo. */
  async forget(language, words) {
    const deleted = await deleteWordsList(language, words);
    this.#changed(language, deleted.map(e => ({ word: e.word, level: LEVEL_UNKNOWN })));
    return deleted;
  }

  /** Store rows of { language, word, level }, as from an export or an undo. */
  async import(rows) {
    const stored = await importVocab(rows);
    const byLanguage = new Map();
    for (const { language, word, level } of stored) {
      if (!byLanguage.has(language)) byLanguage.set(language, []);
      byLanguage.get(language).push({ word, level });
    }
    for (const [language, entries] of byLanguage) this.#changed(language, entries);
  }

  #changed(language, entries) {
    if (entries.length > 0) {
      this.dispatchEvent(new CustomEvent('change', { detail: { language, entries } }));
    }
  }
}

export const vocabulary = new Vocabulary();
