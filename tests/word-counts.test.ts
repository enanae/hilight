// R22 lucia-2, graham-3, hana-1 and 2, mats-5, priya-3: one count of the reader's words for every screen, whose levels
// add up to the whole, and a join of forms under their dictionary form that never lowers a level and is said once.
import { IDBFactory } from 'fake-indexeddb';
import { beforeEach, describe, expect, it } from 'vitest';
import { closeDatabases, getWords, putWords } from '../src/vocab/db';
import { createVocabulary, type WordForms } from '../src/vocab/vocabulary';
import { createFormStore } from '../src/phrases/forms';
import { countWords, savedWordLevels } from '../src/vocab/word-count';
import type { Level, VocabChange } from '../src/types';
import { describeBackup } from '../src/app/backup';

beforeEach(async () => {
  await closeDatabases();
  indexedDB = new IDBFactory();
  localStorage.clear();
});

const rank = (level: Level) => level;

function setUp(cached: Record<string, Record<string, string>>, settled = true) {
  const store = createFormStore({ read: async (language) => new Map(Object.entries(cached[language] ?? {})), write: async () => {} });
  const forms: WordForms = { ...store, settled: () => settled };
  const vocab = createVocabulary({ forms, rank });
  const changes: VocabChange[] = [];
  vocab.subscribe((change) => changes.push(change));
  return { vocab, changes };
}

const sum = (count: { byLevel: Map<Level, number> }) => [...count.byLevel.values()].reduce((a, b) => a + b, 0);

describe('countWords', () => {
  it('counts each word once under the word whose level it shows, and its levels add up to the whole', () => {
    const keyOf = (word: string) => ({ abrió: 'abrir', abrimos: 'abrir', skolen: 'skole', bajaba: 'bajar', bajó: 'bajar' })[word] ?? word;
    const rows = [
      { word: 'abrir', level: 1 as Level },
      { word: 'abrió', level: 2 as Level },
      { word: 'abrimos', level: 2 as Level },
      { word: 'bajaba', level: 2 as Level },
      { word: 'bajó', level: 1 as Level },
      { word: 'casa', level: 2 as Level },
    ];
    // abrir keeps its own row's level; bajar, with only forms, the one further along.
    expect(savedWordLevels(rows, keyOf, rank)).toEqual(new Map([['abrir', 1], ['bajar', 2], ['casa', 2]]));
    const count = countWords(rows, keyOf, rank);
    expect(count.total).toBe(3);
    expect(count.byLevel).toEqual(new Map([[1, 1], [2, 2]]));
    expect(sum(count)).toBe(count.total);
  });

  it('leaves out ignored words and rows at no level', () => {
    const count = countWords([{ word: 'Rosa', level: 2 }, { word: 'casa', level: 0 as Level }, { word: 'mesa', level: 1 }], (w) => w, rank, undefined, (word) => word === 'Rosa');
    expect(count).toEqual({ total: 1, byLevel: new Map([[1, 1]]) });
  });
});

describe('the join of forms under their dictionary form', () => {
  it('joins forms at one level, says it is a join, and never lowers a level', async () => {
    await putWords([
      { language: 'es', word: 'preguntaba', level: 1 },
      { language: 'es', word: 'preguntó', level: 1 },
      // A Known dictionary form and a Learning form of it: they join at Known, the one further along; nothing goes down.
      { language: 'es', word: 'bajar', level: 2 },
      { language: 'es', word: 'bajó', level: 1 },
      { language: 'es', word: 'casa', level: 2 },
    ]);
    const before = countWords(
      (await getWords('es')).map(({ word, level }) => ({ word, level })),
      (w) => w,
      rank,
    );
    expect(before.total).toBe(5);
    const { vocab, changes } = setUp({ es: { preguntaba: 'preguntar', preguntó: 'preguntar', bajó: 'bajar' } });
    await vocab.load('es');
    expect(vocab.level('es', 'preguntar')).toBe(1);
    expect(vocab.level('es', 'bajar')).toBe(2);
    expect(vocab.level('es', 'bajó')).toBe(2);
    expect(vocab.level('es', 'casa')).toBe(2);
    const joined = changes.find((c) => c.moved && c.moved.length > 0);
    expect(joined?.joined).toBe(true);
    expect(joined?.moved).toEqual([
      { from: 'bajó', to: 'bajar' },
      { from: 'preguntaba', to: 'preguntar' },
      { from: 'preguntó', to: 'preguntar' },
    ]);
    const after = countWords(vocab.saved('es'), (w) => vocab.levelWord('es', w), rank);
    // preguntar, bajar (with bajó), casa: Learning 1, Known 2, adding up to 3.
    expect(after).toEqual({ total: 3, byLevel: new Map([[1, 1], [2, 2]]) });
  });

  it('shows a saved form its own level while its dictionary form has none and the forms are not final yet (R22 hana-5)', async () => {
    await putWords([{ language: 'nb', word: 'vokst', level: 1 }]);
    const { vocab } = setUp({ nb: { vokst: 'vokse' } }, false);
    await vocab.load('nb');
    expect(vocab.levelWord('nb', 'vokst')).toBe('vokse');
    // Not Unknown, the level of vokse, which has no row.
    expect(vocab.level('nb', 'vokst')).toBe(1);
    expect(countWords(vocab.saved('nb'), (w) => vocab.levelWord('nb', w), rank)).toEqual({ total: 1, byLevel: new Map([[1, 1]]) });
  });
});

describe("a backup's message", () => {
  it('counts the words as Vocabulary does, not the rows', () => {
    const words = [
      { language: 'xx', word: 'a', level: 1 as const },
      { language: 'xx', word: 'b', level: 2 as const },
    ];
    expect(describeBackup({ words, phrases: [], notes: [] }, 'f.json')).toBe('f.json holds 2 words, 0 phrases and 0 notes.');
  });

  it('counts the notes on phrases with those on words', () => {
    const phrase = { language: 'xx', id: 'a b', text: 'a b', level: 1 as const, note: 'mine' };
    const notes = [{ language: 'xx', word: 'a', text: 'mine too' }];
    const backup = { words: [], phrases: [phrase, { ...phrase, id: 'c d', note: undefined }], notes } as unknown as Parameters<typeof describeBackup>[0];
    expect(describeBackup(backup, 'f.json')).toBe('f.json holds 0 words, 2 phrases and 2 notes.');
  });

  it('names each language with its count when it holds more than one, the most first (R23 nina-5)', () => {
    const words = [
      { language: 'it', word: 'nonna', level: 1 as const },
      { language: 'fr', word: 'océan', level: 2 as const },
      { language: 'nb', word: 'hund', level: 1 as const },
      { language: 'nb', word: 'rev', level: 2 as const },
      { language: 'nb', word: 'bok', level: 2 as const },
      { language: 'fr', word: 'chien', level: 2 as const },
    ];
    expect(describeBackup({ words, phrases: [], notes: [], books: [] }, 'f.json')).toBe(
      'f.json holds 6 words (3 Norwegian, 2 French and 1 Italian), 0 phrases, 0 notes and 0 books.',
    );
  });
});
