/**
 * Who marked a word is kept with the word (promises B-011 and N-vocab-12): "Only words you marked", the filters of the
 * words HiLight marked and the word page's line read it from the word, so they do not change by themselves when the
 * change that marked it leaves Changes after 30 days.
 */
import { IDBFactory } from 'fake-indexeddb';
import { openDB } from 'idb';
import { beforeEach, describe, expect, it } from 'vitest';
import { closeDatabases, getAllWords, putWords } from '../src/vocab/db';
import { createVocabulary, vocabulary } from '../src/vocab/vocabulary';
import { indexChanges, markedByIn, wordsMarked, wordsMarkedByHow } from '../src/vocab/marked-by';
import { forgetChange, KEEP_CHANGES_MS, listChanges, recordChange, rowLevels } from '../src/vocab/changes';

beforeEach(async () => {
  await closeDatabases();
  indexedDB = new IDBFactory();
});

/** No change kept any more: what the filters had to go on after 30 days. */
const noChanges = indexChanges([]);

describe('who marked a word, kept with the word (B-011, N-vocab-12)', () => {
  it('outlives the 30 days a change is kept, and survives a reload', async () => {
    const vocab = createVocabulary();
    await vocab.set('es', [{ word: 'taller', level: 5 }, { word: 'casa', level: 1 }]);
    await vocab.markHow!('es', ['taller'], 'read-past');
    expect(vocab.how!('es', 'taller')).toBe('read-past');
    // Months later: the change has left Changes, and the word still says HiLight marked it.
    expect(markedByIn(noChanges, vocab, 'es', 'taller')).toMatchObject({ how: 'read-past', level: 5 });
    expect(markedByIn(noChanges, vocab, 'es', 'casa')).toBeNull();

    await closeDatabases();
    const again = createVocabulary();
    await again.load('es');
    expect(again.how!('es', 'taller')).toBe('read-past');
    expect(markedByIn(noChanges, again, 'es', 'taller')).toMatchObject({ how: 'read-past', level: 5 });
  });

  it('goes when the reader sets the word, and when an undo puts the word back', async () => {
    const vocab = createVocabulary();
    await vocab.set('es', [{ word: 'taller', level: 5 }, { word: 'pueblo', level: 5 }]);
    await vocab.markHow!('es', ['taller', 'pueblo'], 'rest-of-chapter');
    await vocab.set('es', [{ word: 'taller', level: 2 }]);
    expect(vocab.how!('es', 'taller')).toBeUndefined();
    expect(markedByIn(noChanges, vocab, 'es', 'taller')).toBeNull();
    await vocab.set('es', [{ word: 'pueblo', level: 0, changed: 1000 }], { exact: true, dated: true });
    expect(vocab.how!('es', 'pueblo')).toBeUndefined();
    expect((await getAllWords()).find((row) => row.word === 'taller')).not.toHaveProperty('how');
  });

  it('keeps a word that was only dated again as HiLight marked it', async () => {
    const vocab = createVocabulary();
    await vocab.set('es', [{ word: 'casa', level: 5 }]);
    await vocab.markHow!('es', ['casa'], 'copy');
    await vocab.set('es', [{ word: 'casa', level: 5, changed: 1000 }], { exact: true, dated: true });
    expect(vocab.how!('es', 'casa')).toBe('copy');
  });

  it('loads an older row without it exactly as before, and reads such a word from Changes', async () => {
    await putWords([{ language: 'es', word: 'gato', level: 2, changed: 1000 }]);
    const vocab = createVocabulary();
    await vocab.load('es');
    expect(vocab.level('es', 'gato')).toBe(2);
    expect(vocab.how!('es', 'gato')).toBeUndefined();
    expect(vocab.exportRows('es')).toEqual([{ language: 'es', word: 'gato', level: 2, changed: 1000 }]);
    const fromChanges = indexChanges([{ id: '1', at: 1000, language: 'es', cause: { kind: 'read-past' }, words: [{ word: 'gato', before: 0, after: 2 }] }]);
    expect(markedByIn(fromChanges, vocab, 'es', 'gato')).toMatchObject({ how: 'read-past' });
  });

  it('is a plain field of the stored row, which an older version reads as before', async () => {
    const vocab = createVocabulary();
    await vocab.set('es', [{ word: 'taller', level: 5 }]);
    await vocab.markHow!('es', ['taller'], 'read-past');
    const db = await openDB('hilight-vocab');
    const row = (await db.get('words', ['es', 'taller'])) as Record<string, unknown>;
    db.close();
    expect(row).toMatchObject({ language: 'es', word: 'taller', level: 5, how: 'read-past' });
    expect(typeof row.changed).toBe('number');
  });

  it('goes into a backup and comes back from it', async () => {
    const vocab = createVocabulary();
    await vocab.set('es', [{ word: 'taller', level: 5 }]);
    await vocab.markHow!('es', ['taller'], 'read-past');
    const rows = vocab.exportRows('es');
    expect(rows[0]).toMatchObject({ how: 'read-past' });
    await closeDatabases();
    indexedDB = new IDBFactory();
    const fresh = createVocabulary();
    await fresh.load('es');
    await fresh.importRows([...rows, { language: 'es', word: 'raro', level: 1, how: 'not a way' }]);
    expect(fresh.how!('es', 'taller')).toBe('read-past');
    expect(fresh.how!('es', 'raro')).toBeUndefined();
  });

  it('is written by a change HiLight keeps in Changes, for the words it gave a level', async () => {
    const now = Date.now();
    for (const change of await listChanges(now + 2 * KEEP_CHANGES_MS)) await forgetChange(change.id);
    const previous = await vocabulary.set('es', [{ word: 'sombrero', level: 5 }, { word: 'mesa', level: 5 }]);
    await recordChange('es', { kind: 'read-past', book: 'El reloj' }, previous, rowLevels(vocabulary.saved('es')), now);
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(vocabulary.how!('es', 'sombrero')).toBe('read-past');
    expect(vocabulary.hows!('es').get('mesa')).toBe('read-past');
    // A change that is not HiLight marking words (forms put together, words forgotten) writes nothing.
    const forgot = await vocabulary.set('es', [{ word: 'mesa', level: 0 }]);
    await recordChange('es', { kind: 'forget' }, forgot, rowLevels(vocabulary.saved('es')), now);
    expect(vocabulary.how!('es', 'mesa')).toBeUndefined();
    expect(markedByIn(noChanges, vocabulary, 'es', 'sombrero')).toMatchObject({ how: 'read-past', level: 5 });
  });

  it('lists the words HiLight marked for Vocabulary’s filters with no change kept', async () => {
    const vocab = createVocabulary();
    await vocab.set('es', [{ word: 'taller', level: 5 }, { word: 'casa', level: 1 }]);
    await vocab.markHow!('es', ['taller'], 'read-past');
    expect([...wordsMarked(vocab, 'es', 'read-past')]).toEqual(['taller']);
    expect([...wordsMarked(vocab, 'es', 'copy')]).toEqual([]);
  });

  it('lists the words HiLight marked, every way at once, as each way alone does', async () => {
    const vocab = createVocabulary();
    await vocab.set('es', [{ word: 'taller', level: 5 }, { word: 'casa', level: 1 }, { word: 'mesa', level: 4 }, { word: 'sol', level: 2 }]);
    await vocab.markHow!('es', ['taller'], 'read-past');
    await vocab.markHow!('es', ['mesa'], 'rest-of-chapter');
    await vocab.markHow!('es', ['sol', 'casa'], 'copy');
    const all = wordsMarkedByHow(vocab, 'es');
    for (const how of ['read-past', 'rest-of-chapter', 'copy'] as const) expect([...all[how]].sort()).toEqual([...wordsMarked(vocab, 'es', how)].sort());
    expect([...all.copy].sort()).toEqual(['casa', 'sol']);
  });
});
