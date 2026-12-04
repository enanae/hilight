// A level stays on the word it was given to until the language's table of forms has had its say (Ane, 4 Dec 2026:
// "lo", "una" and "los" came back unknown after every update). Before the table is read, a word's dictionary form is
// a guess from earlier lookups ("los" → "el"); the table says "los" is a dictionary form of its own.
import { IDBFactory } from 'fake-indexeddb';
import { beforeEach, describe, expect, it } from 'vitest';
import { closeDatabases, getWords, putWords } from '../src/vocab/db';
import { createVocabulary } from '../src/vocab/vocabulary';
import { createFormStore, type FormTables } from '../src/phrases/forms';
import { lookUpForms } from '../src/forms/registry';
import { parseFormTable, type FormTable } from '../src/forms/table';

beforeEach(async () => {
  await closeDatabases();
  indexedDB = new IDBFactory();
  localStorage.clear();
});

/** The Spanish table's lines for these words: each is a dictionary form of its own, and a form of another word too. */
const SPANISH = parseFormTable(['#hilight-forms 1 lemma-edits', 'el 0lo|1 0los|1', 'lo 2|0', 'los 3|0', 'un 2a|1', 'una 3|0'].join('\n') + '\n');

/** Tables that arrive (or are known not to come) when the test says so. */
function lateTables() {
  let table: FormTable | null = null;
  let settled = false;
  const listeners = new Set<(language: string) => void>();
  const tables: FormTables = {
    answer: (language, word) => (table ? lookUpForms(table, language, word) : null),
    formsOf: (_, lemma) => table?.formsOf(lemma) ?? [],
    subscribe: (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    settled: () => settled,
  };
  const tell = () => listeners.forEach((listener) => listener('es'));
  return {
    tables,
    arrive() {
      table = SPANISH;
      settled = true;
      tell();
    },
    neverComes() {
      settled = true;
      tell();
    },
  };
}

/** The lemma cache as earlier lookups left it, the saved rows, and the vocabulary reading them. */
async function setUp() {
  const late = lateTables();
  const cached = new Map<string, string | null>([['los', 'el'], ['una', 'un'], ['lo', 'él']]);
  const store = createFormStore({ read: async () => cached, write: async () => {}, tables: late.tables });
  await putWords([
    { language: 'es', word: 'los', level: 2 },
    { language: 'es', word: 'una', level: 2 },
    { language: 'es', word: 'lo', level: 1 },
  ]);
  const vocab = createVocabulary({ forms: store });
  await store.load('es');
  await vocab.load('es');
  return { vocab, late };
}

const storedRows = async () => Object.fromEntries((await getWords('es')).map((row) => [row.word, row.level]));

describe('saved levels while the table of forms is on its way', () => {
  it('stay on their words, and the table keeps them there', async () => {
    const { vocab, late } = await setUp();
    expect(await storedRows()).toEqual({ los: 2, una: 2, lo: 1 });
    late.arrive();
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(vocab.level('es', 'los')).toBe(2);
    expect(vocab.level('es', 'una')).toBe(2);
    expect(vocab.level('es', 'lo')).toBe(1);
    // el, un and él were never given a level.
    expect(vocab.level('es', 'el')).toBe(0);
    expect(await storedRows()).toEqual({ los: 2, una: 2, lo: 1 });
  });

  it('move to the forms the lookups gave once it is known that no table comes', async () => {
    const { vocab, late } = await setUp();
    late.neverComes();
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(vocab.level('es', 'los')).toBe(2);
    expect(await storedRows()).toEqual({ el: 2, un: 2, 'él': 1 });
  });
});
