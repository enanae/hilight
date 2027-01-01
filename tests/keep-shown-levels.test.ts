// A reader's words go on showing the levels they showed before the rule for a spelling of several words changed
// (22 Dec 2026): "fue" showed ser or ir, whichever the reader had marked further along.
import { IDBFactory } from 'fake-indexeddb';
import { beforeEach, describe, expect, it } from 'vitest';
import { makeBackup, restoreBackup } from '../src/app/backup';
import { recordEncounter } from '../src/app/encounters';
import { cleanKeptShown, followedBefore, KEPT_SHOWN_KEY, keepShownLevels } from '../src/app/keep-shown-levels';
import { setFormTable } from '../src/forms/registry';
import { loadWordPairs } from '../src/forms/word-pairs';
import { parseFormTable } from '../src/forms/table';
import { withUsualFirst } from '../src/forms/usual';
import { forms } from '../src/phrases/forms';
import { closeDatabases, getWords, putWords } from '../src/vocab/db';
import { vocabulary } from '../src/vocab/vocabulary';
import type { Level } from '../src/types';
import { SPANISH } from './fixtures/form-tables';

const seen = { sentence: 'Fue a casa.', book: 'Libro', at: 1 } as unknown as Parameters<typeof recordEncounter>[2];

describe('the word a spelling followed before', () => {
  const levels: Record<string, Level> = { ser: 2, ir: 1 };
  const levelOf = (word: string) => levels[word];

  it('is the one the reader had marked further along', () => {
    expect(followedBefore('es', 'fue', ['ir', 'ser'], levelOf)).toBe('ser');
  });

  it('is none where no candidate has a level, or the word is listed as itself first', () => {
    expect(followedBefore('es', 'vino', ['venir', 'vino'], levelOf)).toBeUndefined();
    expect(followedBefore('es', 'casa', ['casa', 'ser'], levelOf)).toBeUndefined();
  });
});

describe('keeping what words showed', () => {
  beforeEach(async () => {
    await closeDatabases();
    indexedDB = new IDBFactory();
    localStorage.clear();
  });

  it('happens once per language, changes no saved level, and is remembered in backups', async () => {
    const rows = [
      { language: 'es', word: 'ser', level: 2 as const },
      { language: 'es', word: 'ir', level: 1 as const },
    ];
    await putWords(rows);
    await vocabulary.load('es');
    recordEncounter('es', 'fue', seen);
    // No table yet: nothing is known.
    expect(await keepShownLevels('es')).toBe(0);
    await loadWordPairs('es');
    setFormTable('es', withUsualFirst(parseFormTable(SPANISH), new Map([['limpio', 'limpio']])));
    expect(vocabulary.level('es', 'fue')).toBe(1);

    expect(await keepShownLevels('es')).toBe(1);
    expect(vocabulary.level('es', 'fue')).toBe(2);
    expect(vocabulary.level('es', 'iba')).toBe(1);
    expect((await getWords('es')).map(({ word, level }) => [word, level]).sort()).toEqual([['ir', 1], ['ser', 2]]);
    expect(await keepShownLevels('es')).toBe(0);

    const backup = JSON.parse(JSON.stringify(await makeBackup()));
    expect(Object.keys(backup.settings.levelsKeptShown)).toEqual(['es']);
    // The same backup opened here: nothing to go through again. One from an earlier version: its words are.
    await restoreBackup(backup);
    expect(Object.keys(JSON.parse(localStorage.getItem(KEPT_SHOWN_KEY)!))).toEqual(['es']);
    delete backup.settings.levelsKeptShown;
    await restoreBackup(backup);
    expect(JSON.parse(localStorage.getItem(KEPT_SHOWN_KEY)!)).toEqual({});
  });

  it('leaves a spelling the reader has read as one word already', async () => {
    forms.readAs('es', 'voy', 'ir');
    recordEncounter('es', 'voy', seen);
    await keepShownLevels('es');
    expect(forms.readingOf('es', 'voy')).toBe('ir');
  });

  it('reads only what it wrote', () => {
    expect(cleanKeptShown({ es: '2026-12-22', 7: 'x', nb: 3 })).toEqual({ es: '2026-12-22' });
    expect(cleanKeptShown('es')).toBeUndefined();
  });
});
