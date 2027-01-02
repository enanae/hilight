// English got a table of word forms after readers had marked words in it (28 Dec 2026). The table tells at once that "is"
// and "are" are both "be", and changes no level that was given before it.
import { readFileSync } from 'node:fs';
import { IDBFactory } from 'fake-indexeddb';
import { beforeAll, describe, expect, it } from 'vitest';
import { beforeFirstTable, tableCameLater } from '../src/app/first-table';
import { keepShownLevels } from '../src/app/keep-shown-levels';
import { setFormTable } from '../src/forms/registry';
import { withUsualFirst } from '../src/forms/usual';
import { loadWordPairs } from '../src/forms/word-pairs';
import { parseFormTable } from '../src/forms/table';
import { forms } from '../src/phrases/forms';
import { closeDatabases, getWords, putLemmas, putWords } from '../src/vocab/db';
import { vocabulary } from '../src/vocab/vocabulary';
import type { Level } from '../src/types';

const TABLE = withUsualFirst(
  parseFormTable(
    ['#hilight-forms 1 lemma-edits', 'be 0are|0 0is|0 2|0', 'go 0went|0 2es|0 2|0', 'hidden 6|0', 'hide 3den|1 4|0', 'mother 6|0 6s|0'].join('\n') + '\n',
  ),
  new Map([['hidden', 'hidden']]),
);

/** The table as the app puts it to use the first time a book in English is opened with it. */
async function openWithTable(): Promise<void> {
  await beforeFirstTable('en', TABLE);
  await loadWordPairs('en');
  setFormTable('en', TABLE);
  await keepShownLevels('en');
}

const saved = async () => Object.fromEntries((await getWords('en')).map(({ word, level }) => [word, level]));
const shown = (...words: string[]): Level[] => words.map((word) => vocabulary.level('en', word));

// One vocabulary for the whole file, as in the app: each step goes on from the one before.
describe('the first table of a language that readers had marked words in', () => {
  beforeAll(() => localStorage.clear());

  it('leaves every level as it was given', async () => {
    await closeDatabases();
    indexedDB = new IDBFactory();
    const given = { is: 2, are: 1, went: 1, hide: 2 } as const;
    await putWords(Object.entries(given).map(([word, level]) => ({ language: 'en', word, level })));
    await putLemmas('en', new Map([['hidden', 'hide']]));
    await vocabulary.load('en');
    expect(shown('is', 'are', 'went', 'hidden')).toEqual([2, 1, 1, 2]);

    await openWithTable();
    expect(shown('is', 'are', 'went', 'hidden')).toEqual([2, 1, 1, 2]);
    expect(await saved()).toMatchObject({ is: 2, are: 1 });
  });

  it('shows the level on the other forms of a word that was marked', () => {
    expect(shown('go', 'goes')).toEqual([1, 1]);
  });

  it('keeps the levels apart when a lookup says later that they are one word', () => {
    forms.learn('en', 'are', 'be', true);
    forms.learn('en', 'is', 'be', true);
    expect(shown('is', 'are')).toEqual([2, 1]);
  });

  it('gives every form the level the reader gives one of them from then on, at once', async () => {
    await vocabulary.set('en', [{ word: 'are', level: 1 }]);
    expect(shown('is', 'are', 'be')).toEqual([1, 1, 1]);
  });

  it("reads a word with 's as the word itself, but not one that is short for two words", async () => {
    await vocabulary.set('en', [{ word: 'mother', level: 1 }]);
    expect(shown("mother's", 'mother’s', "that's")).toEqual([1, 1, 0]);
  });
});

describe('the list of tables that version 2.5.0 reads', () => {
  // It asks for the newest list at every start until it is updated, and joined the levels of "is" and "are" itself.
  it('names every table but those that came later', () => {
    const languages = (name: string) => JSON.parse(readFileSync(`public/forms/${name}`, 'utf8') as string).languages as Record<string, unknown>;
    const today = Object.entries(languages('tables.json'));
    expect(today.map(([code]) => code).filter(tableCameLater)).toEqual(['en']);
    expect(languages('index.json')).toEqual(Object.fromEntries(today.filter(([code]) => !tableCameLater(code))));
  });
});
