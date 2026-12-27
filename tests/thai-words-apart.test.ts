// Thai words an earlier version took as one and that are now two give their level to the parts that have none (red team
// of 25 Dec 2026: ใช่ showed no level after the update, where ไม่ใช่ had been marked).
import { readFileSync } from 'node:fs';
import { IDBFactory } from 'fake-indexeddb';
import { gunzipSync, strFromU8 } from 'fflate';
import { beforeEach, describe, expect, it } from 'vitest';
import { levelsOfParts, partsMessage } from '../src/app/thai-words-apart';
import { parseWordCounts } from '../src/text/best-split';
import { setThaiWords, thaiWordsApart } from '../src/text/thai-words';
import type { Level } from '../src/types';

const LIST = parseWordCounts(strFromU8(gunzipSync(new Uint8Array(readFileSync('public/words/th.txt.gz')))));

describe('the words a saved Thai word is now read as', () => {
  beforeEach(() => setThaiWords(LIST));

  it('are its listed words', () => {
    expect(thaiWordsApart('ไม่ใช่')).toEqual(['ไม่', 'ใช่']);
    expect(thaiWordsApart('ในปี')).toEqual(['ใน', 'ปี']);
  });

  it('are none for a word of the list, and for a name', () => {
    expect(thaiWordsApart('ห้องสมุด')).toBeUndefined();
    expect(thaiWordsApart('โรฮาน')).toBeUndefined();
  });

  it('give no level where a part has one, and the one furthest along where two words share a part', () => {
    const saved = new Map<string, Level>([['ไม่ใช่', 2], ['ไม่', 1], ['ไม่มี', 1], ['มี', 2], ['ก็ใช่', 1]]);
    const parts: Record<string, string[]> = { ไม่ใช่: ['ไม่', 'ใช่'], ไม่มี: ['ไม่', 'มี'], ก็ใช่: ['ก็', 'ใช่'] };
    expect(levelsOfParts(saved, (word) => parts[word])).toEqual([{ word: 'ใช่', level: 2 }, { word: 'ก็', level: 1 }]);
  });

  it('are named in the message', () => {
    const some = ['ใช่', 'ปี', 'มี', 'รู้'].map((word) => ({ word, level: 2 as const }));
    expect(partsMessage(some.slice(0, 1))).toBe('HiLight now splits some longer Thai words in two. “ใช่” now has the level you gave the longer word.');
    expect(partsMessage(some.slice(0, 2))).toBe('HiLight now splits some longer Thai words in two. “ใช่” and “ปี” now have the levels you gave the longer words.');
    expect(partsMessage(some)).toBe('HiLight now splits some longer Thai words in two. 4 words, such as “ใช่”, “ปี” and “มี”, now have the levels you gave the longer words.');
  });
});

describe('giving the parts their level in the app', () => {
  beforeEach(async () => {
    const { closeDatabases } = await import('../src/vocab/db');
    await closeDatabases();
    indexedDB = new IDBFactory();
    localStorage.clear();
    setThaiWords(LIST);
  });

  it('happens once, with an undo, and again after a backup with Thai words', async () => {
    const { putWords } = await import('../src/vocab/db');
    const { vocabulary } = await import('../src/vocab/vocabulary');
    const { updateChanges } = await import('../src/app/state');
    const { forgetThaiParts, giveThaiPartsLevels } = await import('../src/app/thai-words-apart');
    await putWords([{ language: 'th', word: 'ไม่ใช่', level: 2 }, { language: 'th', word: 'ไม่', level: 1 }]);
    expect(await giveThaiPartsLevels('de')).toBe(0);
    expect(await giveThaiPartsLevels('th')).toBe(1);
    expect(vocabulary.level('th', 'ใช่')).toBe(2);
    expect(vocabulary.level('th', 'ไม่')).toBe(1);
    expect(vocabulary.level('th', 'ไม่ใช่')).toBe(2);
    expect(updateChanges.value.find((row) => row.message.includes('“ใช่”'))?.undo).toBeDefined();
    // Once only: a level the reader takes away later stays away.
    await vocabulary.set('th', [{ word: 'ใช่', level: 0 }]);
    expect(await giveThaiPartsLevels('th')).toBe(0);
    forgetThaiParts(['de']);
    expect(await giveThaiPartsLevels('th')).toBe(0);
    forgetThaiParts(['th']);
    expect(await giveThaiPartsLevels('th')).toBe(1);
  });
});
