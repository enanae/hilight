/**
 * Regression: lemmas cached by earlier code are ignored, because that code
 * recorded a failed fetch as "not in Wiktionary" and could hold the entry
 * of another language. Lemmas cached by the current code are read back.
 */
import { describe, it, expect } from 'vitest';

function openStoreWithOldLemma(lemma) {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open('hilight-vocab', 3);
    req.onupgradeneeded = () => {
      const db = req.result;
      const words = db.createObjectStore('words', { keyPath: ['language', 'word'] });
      words.createIndex('by_language', 'language', { unique: false });
      words.createIndex('by_level', ['language', 'level'], { unique: false });
      const lemmas = db.createObjectStore('lemma-cache', { keyPath: ['language', 'word'] });
      lemmas.createIndex('by_language', 'language', { unique: false });
      db.createObjectStore('definition-cache', { keyPath: ['language', 'word'] });
      lemmas.put(lemma);
    };
    req.onsuccess = () => { req.result.close(); resolve(); };
    req.onerror = () => reject(req.error);
  });
}

describe('lemma cache', () => {
  it('ignores an entry stored by earlier code', async () => {
    await openStoreWithOldLemma({ language: 'es', word: 'corriendo', lemma: null });
    const { getLemmaCache } = await import('../../src/vocab-store.js');
    expect((await getLemmaCache('es')).size).toBe(0);
  });

  it('reads back an entry stored by the current code', async () => {
    const { getLemmaCache, putLemmas } = await import('../../src/vocab-store.js');
    await putLemmas([{ language: 'es', word: 'corriendo', lemma: 'correr' }]);
    expect((await getLemmaCache('es')).get('corriendo')).toBe('correr');
  });
});
