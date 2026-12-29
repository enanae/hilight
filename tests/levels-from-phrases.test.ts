// A word is never filed under the several words its dictionary names for it, and levels moved there go back (29 Dec 2026).
import { IDBFactory } from 'fake-indexeddb';
import { beforeEach, describe, expect, it } from 'vitest';
import { lookedUpFormsFor } from '../src/app/backup-looked-up';
import { moveLevelsBackFromPhrases } from '../src/app/levels-from-phrases';
import { createFormStore, entryForms } from '../src/phrases/forms';
import { records, saveRecord } from '../src/practice/store';
import { listChanges } from '../src/vocab/changes';
import { closeDatabases, getLemmas, putLemmas, putWords } from '../src/vocab/db';
import type { DictionaryEntry } from '../src/types';
import { rowKeys } from '../src/vocab/groups';
import { oneWordForm } from '../src/text/word-key';

describe('oneWordForm', () => {
  it.each([
    ['de', 'sonne', 'so eine', 'sonne'],
    ['de', 'vorm', 'vor and dem', 'vorm'],
    ['de', 'ging', 'gehen', 'gehen'],
    ['vi', 'hà nội', 'Hà Nội', 'Hà Nội'],
    ['vi', 'ny', 'người yêu', 'người yêu'],
  ])('%s %s, for which the dictionary names %s, goes by %s', (language, word, form, expected) => {
    expect(oneWordForm(language, word, form)).toBe(expected);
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

  it('leaves the level of a Vietnamese word written with a space where the reader set it', async () => {
    const { vocabulary } = await import('../src/vocab/vocabulary');
    await putWords([{ language: 'vi', word: 'người yêu', level: 2 }]);
    await putLemmas('vi', new Map([['ny', 'người yêu']]));
    expect(await moveLevelsBackFromPhrases('vi')).toBe(0);
    expect(vocabulary.saved('vi').map(({ word, level }) => [word, level])).toEqual([['người yêu', 2]]);
  });

  it('takes the place in Practice back with the level', async () => {
    const { vocabulary } = await import('../src/vocab/vocabulary');
    saveRecord('nl', 'van de', { box: 2, due: 100 });
    await putWords([{ language: 'nl', word: 'van de', level: 2 }]);
    await putLemmas('nl', new Map([['vande', 'van de']]));
    await moveLevelsBackFromPhrases('nl');
    expect(vocabulary.level('nl', 'vande')).toBe(2);
    expect(records('nl')).toEqual({ vande: { box: 2, due: 100 } });
  });

  it('keeps the level set last where the word was marked again, and the other under Recent changes', async () => {
    const { vocabulary } = await import('../src/vocab/vocabulary');
    await putWords([{ language: 'it', word: 'in il', level: 3, changed: 1000 }, { language: 'it', word: 'nel', level: 1, changed: 2000 }]);
    await putLemmas('it', new Map([['nel', 'in il']]));
    await moveLevelsBackFromPhrases('it');
    expect(vocabulary.saved('it').map(({ word, level }) => [word, level])).toEqual([['nel', 1]]);
    expect((await listChanges()).map(({ words }) => words)).toEqual([[{ word: 'nel', before: 3, changed: 1000, after: 1 }]]);
  });

  it('still names the phrase in a backup made before the level went back', async () => {
    await putLemmas('de', new Map([['vorm', 'vor and dem']]));
    expect(await lookedUpFormsFor([{ language: 'de', word: 'vor and dem', level: 2 }])).toEqual({ de: { vorm: 'vor and dem' } });
  });
});

describe('a phrase kept as the word a spelling is read as', () => {
  const storeReading = (readings: Map<string, string>) => createFormStore({ read: async () => new Map(), write: async () => {}, readings: { read: () => readings, add: () => {} } });

  it('is not followed', () => {
    const store = storeReading(new Map([['vorm', 'vor and dem']]));
    expect(store.readingOf('de', 'vorm')).toBe('vorm');
    store.readAs('de', 'ans', 'an das');
    expect(store.readingOf('de', 'ans')).toBe('ans');
    store.learn('de', 'fürs', 'für das');
    expect(store.formOf('de', 'fürs')).toBe('fürs');
  });

  it('is not offered as a dictionary form', () => {
    const entry = { word: 'vorm', definitions: [{ text: 'in front of the', formOf: true, lemma: 'vor and dem' }] } as unknown as DictionaryEntry;
    expect(entryForms('de', 'vorm', entry)).toEqual(['vorm']);
  });
});
