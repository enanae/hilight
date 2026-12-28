import { IDBFactory } from 'fake-indexeddb';
import { beforeEach, describe, expect, it } from 'vitest';
import { giveLevel, ignoreRows, wordsOfRows } from '../src/app/choose-words';
import { closeDatabases } from '../src/vocab/db';
import { notForMe } from '../src/vocab/not-for-me';
import { vocabulary } from '../src/vocab/vocabulary';

beforeEach(async () => {
  await closeDatabases();
  indexedDB = new IDBFactory();
  localStorage.clear();
});

const row = (key: string, ...forms: string[]) => ({ key, words: [{ word: key, level: 0 as const }, ...forms.map((word) => ({ word, level: 0 as const }))] });

describe('choosing several words (story VT8)', () => {
  it('lists each word of the chosen rows once', () => {
    expect(wordsOfRows([row('perro', 'perros'), row('perro')])).toEqual(['perro', 'perros']);
  });

  it('gives every chosen word one level, and Undo brings back each earlier level', async () => {
    await vocabulary.set('xx', [{ word: 'casa', level: 1 }]);
    const undo = await giveLevel('xx', [row('casa'), row('sol')], 2);
    expect(vocabulary.level('xx', 'casa')).toBe(2);
    expect(vocabulary.level('xx', 'sol')).toBe(2);
    await undo();
    expect(vocabulary.level('xx', 'casa')).toBe(1);
    expect(vocabulary.level('xx', 'sol')).toBe(0);
  });

  it('ignores the chosen words, which keep their level for when they are no longer ignored, and Undo takes it back', async () => {
    await vocabulary.set('yy', [{ word: 'luna', level: 1 }]);
    const undo = ignoreRows('yy', [row('luna')]);
    expect(notForMe('yy').has('luna')).toBe(true);
    expect(vocabulary.level('yy', 'luna')).toBe(1);
    await undo();
    expect(notForMe('yy').has('luna')).toBe(false);
    expect(vocabulary.level('yy', 'luna')).toBe(1);
  });
});
