// A word is never filed under the several words its dictionary names for it, and levels moved there go back (29 Dec 2026).
import { IDBFactory } from 'fake-indexeddb';
import { beforeEach, describe, expect, it } from 'vitest';
import { moveLevelsBackFromPhrases } from '../src/app/levels-from-phrases';
import { closeDatabases, getLemmas, putLemmas, putWords } from '../src/vocab/db';
import { rowKeys } from '../src/vocab/groups';
import { oneWordForm } from '../src/text/word-key';

describe('oneWordForm', () => {
  it.each([
    ['sonne', 'so eine', 'sonne'],
    ['vorm', 'vor and dem', 'vorm'],
    ['ging', 'gehen', 'gehen'],
    ['hà nội', 'Hà Nội', 'Hà Nội'],
  ])('%s, for which the dictionary names %s, goes by %s', (word, form, expected) => {
    expect(oneWordForm(word, form)).toBe(expected);
  });
});

describe('levels saved under several words', () => {
  beforeEach(async () => {
    await closeDatabases();
    indexedDB = new IDBFactory();
    localStorage.clear();
  });

  it('lists Sonne under its own word, whatever an earlier look-up stored', async () => {
    await putLemmas('de', new Map([['sonne', 'so eine']]));
    const { keys } = rowKeys([{ word: 'sonne', level: 1 }], await getLemmas('de'), 'de', (word) => word);
    expect(keys.size).toBe(0);
  });

  it('gives the level of "vor and dem" back to vorm, and leaves phrases that no look-up gave', async () => {
    const { vocabulary } = await import('../src/vocab/vocabulary');
    await putWords([{ language: 'de', word: 'vor and dem', level: 2 }, { language: 'de', word: 'zu hause', level: 1 }]);
    await putLemmas('de', new Map([['vorm', 'vor and dem'], ['ging', 'gehen']]));
    expect(await moveLevelsBackFromPhrases('de')).toBe(1);
    expect(vocabulary.saved('de').map(({ word, level }) => [word, level]).sort()).toEqual([['vorm', 2], ['zu hause', 1]]);
    expect(await moveLevelsBackFromPhrases('de')).toBe(0);
  });
});
