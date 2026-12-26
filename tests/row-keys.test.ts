// A noun marked in the German starter book showed as Learning in Vocabulary's list and as Unknown on its page, and a
// level chosen there saved it a second time, as "Schwester" beside "schwester" (found by the browser tests, 25 Dec 2026).
import { IDBFactory } from 'fake-indexeddb';
import { beforeEach, describe, expect, it } from 'vitest';
import { rowKeys } from '../src/vocab/groups';
import { closeDatabases } from '../src/vocab/db';
import { levelForms } from '../src/vocab/level-forms';
import { createVocabulary } from '../src/vocab/vocabulary';
import type { WordLevel } from '../src/types';

const itself = (word: string) => word;
const rowOf = (language: string, word: string, lemma: string, levelWord = itself) => {
  const { keys, asWritten } = rowKeys([{ word, level: 1 }], new Map([[word, lemma]]), language, levelWord);
  const key = keys.get(word) ?? word;
  return [key, asWritten.get(key)];
};

describe("a row of Vocabulary goes by the spelling its word's level is saved in", () => {
  it.each([
    ['de', 'schwester', 'Schwester', 'schwester', 'Schwester'],
    ['de', 'schwestern', 'Schwester', 'schwester', 'Schwester'],
    ['es', 'rosa', 'Rosa', 'rosa', 'Rosa'],
    ['tr', 'istanbul', 'İstanbul', 'istanbul', 'İstanbul'],
    ['tr', 'ısı', 'Isı', 'ısı', 'Isı'],
    ['ar', 'كتب', 'كَتَبَ', 'كتب', 'كَتَبَ'],
    ['ru', 'молоко', 'молоко́', 'молоко', 'молоко́'],
    ['uk', 'зміст', 'змі́ст', 'зміст', 'змі́ст'],
  ])('in %s, %s with the dictionary form %s', (language, word, lemma, key, written) => {
    expect(rowOf(language, word, lemma)).toEqual([key, written]);
  });

  it('and is as before where the dictionary writes the word as it is saved', () => {
    expect(rowOf('es', 'casas', 'casa')).toEqual(['casa', undefined]);
    // A name's dictionary form keeps its capital, and is saved with it.
    expect(rowOf('es', 'juanes', 'Juan')).toEqual(['Juan', undefined]);
    // A Turkish I is another letter than İ.
    expect(rowOf('tr', 'ılık', 'ilik')).toEqual(['ilik', undefined]);
  });

  it("is the word its level is kept under, before the dictionary's form", () => {
    expect(rowOf('de', 'schwestern', 'Schwesterchen', () => 'schwester')).toEqual(['schwester', undefined]);
  });

  it('lists a noun and its plural on one row, written as the noun itself is', () => {
    const words: WordLevel[] = [{ word: 'arme', level: 0 }, { word: 'arm', level: 1 }];
    const { keys, asWritten } = rowKeys(words, new Map([['arme', 'Arm'], ['arm', 'arm']]), 'de', itself);
    expect([keys.get('arme'), keys.get('arm')]).toEqual(['arm', undefined]);
    expect(asWritten.get('arm')).toBeUndefined();
  });
});

describe('a German noun asked for as the dictionary writes it', () => {
  beforeEach(async () => {
    await closeDatabases();
    indexedDB = new IDBFactory();
    localStorage.clear();
  });

  it('shows the level of the saved word, and is saved once', async () => {
    const vocab = createVocabulary({ forms: levelForms });
    await vocab.load('de');
    await vocab.set('de', [{ word: 'schwester', level: 1 }]);
    expect(vocab.level('de', 'Schwester')).toBe(1);
    expect(vocab.levelWord('de', 'Schwester')).toBe('schwester');
    await vocab.set('de', [{ word: 'Schwester', level: 3 }]);
    expect(vocab.saved('de')).toEqual([{ word: 'schwester', level: 3 }]);
  });

  it('is still found where it was saved with its capital before', async () => {
    const vocab = createVocabulary({ forms: levelForms });
    await vocab.load('de');
    await vocab.set('de', [{ word: 'Bruder', level: 2 }], { exact: true });
    expect(vocab.level('de', 'Bruder')).toBe(2);
    await vocab.set('de', [{ word: 'Bruder', level: 3 }]);
    expect(vocab.saved('de')).toEqual([{ word: 'Bruder', level: 3 }]);
  });

  it('keeps the capital of a name in other languages', async () => {
    const vocab = createVocabulary({ forms: levelForms });
    await vocab.load('es');
    await vocab.set('es', [{ word: 'Juan', level: 1 }]);
    expect(vocab.saved('es')).toEqual([{ word: 'Juan', level: 1 }]);
  });
});
