// Saved words that become one word at an awkward moment (src/vocab/vocabulary.ts): brought in from a file, stored by
// another tab, or while the language's words are still being read.
import { IDBFactory } from 'fake-indexeddb';
import { beforeEach, describe, expect, it } from 'vitest';
import { createFormStore, type FormTables } from '../src/phrases/forms';
import type { Level, VocabChange } from '../src/types';
import { closeDatabases, getWords, putWords } from '../src/vocab/db';
import { createVocabulary, undoSet } from '../src/vocab/vocabulary';

beforeEach(async () => {
  await closeDatabases();
  indexedDB = new IDBFactory();
  localStorage.clear();
});

/** A vocabulary whose dictionary knows casas as a form of casa, and what it told the page. */
function setUp({ tabs, tables, left }: { tabs?: string; tables?: FormTables; left?: string[] } = {}) {
  const forms = createFormStore({ read: async () => new Map([['casas', 'casa']]), write: async () => {}, ...(tables && { tables }) });
  const vocab = createVocabulary({ forms, ...(tabs && { tabs }), ...(left && { left: () => new Set(left) }) });
  const changes: VocabChange[] = [];
  vocab.subscribe((change) => changes.push(change));
  return { vocab, changes };
}

const row = (word: string, level: 1 | 2) => ({ language: 'es', word, level });
const storedRows = async () => Object.fromEntries((await getWords('es')).map(({ word, level }) => [word, level]));

describe('rows brought in from a file', () => {
  it('move to their dictionary form at once when it has no other level, and the page and the database follow', async () => {
    const { vocab, changes } = setUp();
    await vocab.load('es');
    await vocab.importRows([row('casas', 2)]);
    expect(vocab.saved('es')).toEqual([{ word: 'casa', level: 2 }]);
    expect(await storedRows()).toEqual({ casa: 2 });
    expect(changes[0]).toMatchObject({ imported: true, entries: [{ word: 'casas', level: 2 }] });
    expect(changes.at(-1)).toMatchObject({ moved: [{ from: 'casas', to: 'casa' }], merged: [] });
  });
});

describe('a level another tab set', () => {
  it('is shown on the forms of the word too', async () => {
    const { vocab, changes } = setUp({ tabs: 'joins-1' });
    const other = setUp({ tabs: 'joins-1' });
    await Promise.all([vocab.load('es'), other.vocab.load('es')]);
    const told = new Promise<void>((resolve) => void vocab.subscribe(() => resolve()));
    await other.vocab.set('es', [{ word: 'casas', level: 1 }]);
    await told;
    expect(vocab.level('es', 'casas')).toBe(1);
    expect(changes).toEqual([{ language: 'es', entries: [{ word: 'casa', level: 1 }], elsewhere: true, forms: ['casas'] }]);
  });

  it('is shown on a form given back a level of its own, of a word left as it is', async () => {
    const here = setUp({ tabs: 'joins-2', left: ['casa'] });
    const other = setUp({ tabs: 'joins-2', left: ['casa'] });
    await Promise.all([here.vocab.load('es'), other.vocab.load('es')]);
    const told = new Promise<void>((resolve) => void here.vocab.subscribe(() => resolve()));
    await other.vocab.set('es', [row('casa', 2), row('casas', 1)], { exact: true });
    await told;
    expect(['casa', 'casas'].map((word) => here.vocab.level('es', word))).toEqual([2, 1]);
  });
});

describe('a table of forms that arrives while the words are being read', () => {
  it('joins them once they are read', async () => {
    await putWords([row('niñas', 1)]);
    let table = false;
    let arrived = (_language: string): void => {};
    const tables: FormTables = {
      answer: (_language, word) => (table && word === 'niñas' ? { self: 'niñas', candidates: ['niña'] } : null),
      formsOf: (_language, lemma) => (table && lemma === 'niña' ? ['niñas'] : []),
      subscribe: (listener) => {
        arrived = listener;
        return () => {};
      },
      settled: () => table,
    };
    const { vocab, changes } = setUp({ tables });
    const reading = vocab.load('es');
    table = true;
    arrived('es');
    await reading;
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(vocab.level('es', 'niña')).toBe(1);
    expect(vocab.level('es', 'niñas')).toBe(1);
    expect(changes.some((change) => change.all)).toBe(true);
  });
});

describe('an undo', () => {
  it('of one word leaves the others, and never touches a word set again since', async () => {
    const { vocab } = setUp();
    const level = (word: string): Level => vocab.level('es', word);
    const undo = undoSet(vocab, 'es', await vocab.set('es', [{ word: 'sol', level: 1 }, { word: 'mar', level: 1 }, { word: 'luz', level: 1 }]));
    await undo(['sol']);
    expect([level('sol'), level('mar'), level('luz')]).toEqual([0, 1, 1]);
    await vocab.set('es', [{ word: 'mar', level: 2 }]);
    await undo();
    expect([level('sol'), level('mar'), level('luz')]).toEqual([0, 2, 0]);
  });
});
