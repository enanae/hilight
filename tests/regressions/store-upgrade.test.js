/**
 * Regression: lemmas cached by an earlier version of the store are dropped,
 * because that version recorded a failed fetch as "not in Wiktionary" and
 * could hold the entry of another language.
 */
import { describe, it, expect } from 'vitest';

function openVersion3WithLemma(lemma) {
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

describe('lemma cache from an earlier version', () => {
  it('is empty after the upgrade', async () => {
    await openVersion3WithLemma({ language: 'es', word: 'corriendo', lemma: null });
    const { getLemmaCache } = await import('../../src/vocab-store.js');
    expect((await getLemmaCache('es')).size).toBe(0);
  });
});
