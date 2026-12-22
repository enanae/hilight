// A backup takes the lookups that decide which level a word shows (22 Dec 2026): without them a looked-up word could show another word's level on the reader's next phone, until it was looked up there too.
import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { makeBackup, restoreBackup } from '../src/app/backup';
import { cleanLookedUpForms, lookupsForSavedWords } from '../src/phrases/looked-up';
import { closeDatabases, getLemmas, putLemmas } from '../src/vocab/db';
import { vocabulary } from '../src/vocab/vocabulary';

const file = (extra: Record<string, unknown>) => ({ app: 'hilight', backup: 1, created: '', words: [], phrases: [], ...extra });

beforeEach(async () => {
  localStorage.clear();
  await closeDatabases();
  indexedDB = new IDBFactory();
});

describe('the lookups a backup takes', () => {
  const known = { formWithoutLookups: (_: string, word: string) => (word === 'casas' ? 'casa' : word), levelWord: (_: string, word: string) => word };
  const taken = (lemmas: [string, string | null][], ...saved: string[]) => lookupsForSavedWords(known, 'es', new Map(lemmas), new Set(saved));

  it('are those that lead to a saved word or away from one', () => {
    expect(taken([['rió', 'rio'], ['fue', 'ser'], ['voy', 'ir']], 'rio', 'fue')).toEqual({ rió: 'rio', fue: 'ser' });
  });

  it('are those that lead to one through another lookup', () => {
    expect(taken([['сот', 'соты'], ['соты', 'сота']], 'сота')).toEqual({ сот: 'соты', соты: 'сота' });
  });

  it('are none that the table of word forms gives anyway, and none that found nothing', () => {
    expect(taken([['casas', 'casa'], ['xyz', null]], 'casa', 'xyz')).toEqual({});
  });
});

describe('a backup opened on another phone', () => {
  it('makes a looked-up word show the level it showed', async () => {
    await putLemmas('fi', new Map([['kirjaani', 'kirja'], ['talossa', 'talo']]));
    await vocabulary.set('fi', [{ word: 'kirja', level: 2 }]);
    const backup = JSON.parse(JSON.stringify(await makeBackup()));
    expect(backup.lookedUpForms).toEqual({ fi: { kirjaani: 'kirja' } });

    await closeDatabases();
    indexedDB = new IDBFactory();
    // The other phone starts HiLight afresh.
    vi.resetModules();
    const [app, db, words] = await Promise.all([import('../src/app/backup'), import('../src/vocab/db'), import('../src/vocab/vocabulary')]);
    await app.restoreBackup(backup);
    expect(await db.getLemmas('fi')).toEqual(new Map([['kirjaani', 'kirja']]));
    expect(words.vocabulary.level('fi', 'kirjaani')).toBe(2);
    await db.closeDatabases();
  });

  it('changes no word that was looked up or shows a level there', async () => {
    await putLemmas('sv', new Map([['var', 'vara']]));
    await vocabulary.set('sv', [{ word: 'bar', level: 1 }]);
    await restoreBackup(file({ words: [{ language: 'sv', word: 'bära', level: 2 }], lookedUpForms: { sv: { var: 'var', bar: 'bära', bars: 'bära' } } }));
    expect((await getLemmas('sv')).get('var')).toBe('vara');
    expect(vocabulary.level('sv', 'bar')).toBe(1);
    expect(vocabulary.level('sv', 'bars')).toBe(2);
  });

  it('opens a file without them, or with something else in their place', async () => {
    expect(cleanLookedUpForms(undefined, () => true)).toEqual({});
    expect(cleanLookedUpForms({ es: { a: 'b', c: 4, '': 'd' }, xx: { e: 'f' }, fr: 'g' }, (code) => code !== 'xx')).toEqual({ es: { a: 'b' } });
    await expect(restoreBackup(file({ lookedUpForms: [1, 2] }))).resolves.toMatchObject({ kind: 'backup' });
  });
});
