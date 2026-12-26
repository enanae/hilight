import { IDBFactory } from 'fake-indexeddb';
import { openDB } from 'idb';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { closeDatabases, deleteDefinitionsFrom, getDefinitionFrom, putDefinition } from '../src/vocab/db';
import type { DictionaryEntry } from '../src/types';

/** The entry kept under `source` alone, or null. */
const getDefinition = async (language: string, word: string, source: string) => (await getDefinitionFrom(language, word, [source]))?.entry ?? null;

const entry = (word: string): DictionaryEntry => ({ word, phonetic: '', definitions: [{ partOfSpeech: 'Noun', text: word }] });

beforeEach(async () => {
  await closeDatabases();
  indexedDB = new IDBFactory();
  localStorage.clear();
});

describe('deleteDefinitionsFrom', () => {
  it('deletes the rows of an old source, with or without the prefix, and keeps the others', async () => {
    await putDefinition('es', 'libro', 'wiktionary', entry('libro'));
    await putDefinition('es', 'casa', 'wiktionary:6', entry('casa'));
    await putDefinition('es', 'perro', 'custom:https://example.org/{word}', entry('perro'));
    // A row from before the v2: prefix.
    const db = await openDB('hilight-vocab', 3);
    await db.put('definition-cache', { language: 'es', word: 'gato', source: 'wiktionary', definition: entry('gato') });

    await deleteDefinitionsFrom(['wiktionary']);
    expect(await getDefinition('es', 'libro', 'wiktionary')).toBeNull();
    expect(await db.get('definition-cache', ['es', 'libro'])).toBeUndefined();
    expect(await db.get('definition-cache', ['es', 'gato'])).toBeUndefined();
    expect(await getDefinition('es', 'casa', 'wiktionary:6')).toEqual(entry('casa'));
    expect(await getDefinition('es', 'perro', 'custom:https://example.org/{word}')).toEqual(entry('perro'));
  });

  it('makes the pass once per device', async () => {
    await deleteDefinitionsFrom(['wiktionary']);
    await putDefinition('es', 'libro', 'wiktionary', entry('libro'));
    await deleteDefinitionsFrom(['wiktionary']);
    expect(await getDefinition('es', 'libro', 'wiktionary')).toEqual(entry('libro'));
  });
});

describe('entries kept under an earlier Wiktionary key', () => {
  it('are shown at once and marked for a fresh copy, under any casing key', async () => {
    const { cachedEntry, isEarlierShape } = await import('../src/dictionary/definition-memory');
    const { WIKTIONARY_SOURCE, EARLIER_WIKTIONARY_SOURCES } = await import('../src/stored-versions');
    const earlier = EARLIER_WIKTIONARY_SOURCES.at(-1)!;
    await putDefinition('es', 'libro', earlier, entry('libro'));
    await putDefinition('de', 'Haar', `${earlier}#capital`, entry('Haar'));
    await putDefinition('es', 'casa', WIKTIONARY_SOURCE, entry('casa'));

    const libro = await cachedEntry('es', 'libro', WIKTIONARY_SOURCE);
    expect(libro?.word).toBe('libro');
    expect(isEarlierShape(libro!)).toBe(true);
    const haar = await cachedEntry('de', 'Haar', `${WIKTIONARY_SOURCE}#capital`);
    expect(isEarlierShape(haar!)).toBe(true);
    const casa = await cachedEntry('es', 'casa', WIKTIONARY_SOURCE);
    expect(isEarlierShape(casa!)).toBe(false);
  });

  it('are not shown for a custom dictionary, nor from keys too old to show', async () => {
    const { cachedEntry } = await import('../src/dictionary/definition-memory');
    const { WIKTIONARY_SOURCE } = await import('../src/stored-versions');
    await putDefinition('es', 'perro', 'wiktionary:5', entry('perro'));
    expect(await cachedEntry('es', 'perro', WIKTIONARY_SOURCE)).toBeNull();
    await putDefinition('es', 'gato', 'wiktionary:8', entry('gato'));
    expect(await cachedEntry('es', 'gato', 'custom:https://example.org/{word}')).toBeNull();
  });
});

describe('reading definitions', () => {
  it('reads the words asked for at the same moment in one transaction, each with its own answer', async () => {
    await putDefinition('es', 'libro', 'wiktionary:9', entry('libro'));
    await putDefinition('es', 'casa', 'wiktionary:8', entry('casa'));
    const db = await openDB('hilight-vocab');
    const transaction = vi.spyOn(Object.getPrototypeOf(db), 'transaction');
    const sources = ['wiktionary:9', 'wiktionary:8'];
    const [libro, casa, perro] = await Promise.all(['libro', 'casa', 'perro'].map((word) => getDefinitionFrom('es', word, sources)));
    expect(transaction).toHaveBeenCalledTimes(1);
    transaction.mockRestore();
    db.close();
    expect(libro).toEqual({ entry: entry('libro'), source: 'wiktionary:9' });
    expect(casa).toEqual({ entry: entry('casa'), source: 'wiktionary:8' });
    expect(perro).toBeNull();
  });
});
