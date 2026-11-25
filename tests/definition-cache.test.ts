import { IDBFactory } from 'fake-indexeddb';
import { openDB } from 'idb';
import { beforeEach, describe, expect, it } from 'vitest';
import { closeDatabases, deleteDefinitionsFrom, getDefinition, putDefinition } from '../src/vocab/db';
import type { DictionaryEntry } from '../src/types';

const entry = (word: string): DictionaryEntry => ({ word, phonetic: '', definitions: [{ partOfSpeech: 'Noun', text: word }] });

beforeEach(async () => {
  await closeDatabases();
  indexedDB = new IDBFactory();
  localStorage.clear();
});

describe('deleteDefinitionsFrom', () => {
  it('deletes the rows of an old source, with or without the prefix, and keeps the others', async () => {
    await putDefinition('es', 'libro', 'wiktionary', entry('libro'));
    await putDefinition('es', 'casa', 'wiktionary:2', entry('casa'));
    await putDefinition('es', 'perro', 'custom:https://example.org/{word}', entry('perro'));
    // A row from before the v2: prefix.
    const db = await openDB('hilight-vocab', 3);
    await db.put('definition-cache', { language: 'es', word: 'gato', source: 'wiktionary', definition: entry('gato') });

    await deleteDefinitionsFrom(['wiktionary']);
    expect(await getDefinition('es', 'libro', 'wiktionary')).toBeNull();
    expect(await db.get('definition-cache', ['es', 'libro'])).toBeUndefined();
    expect(await db.get('definition-cache', ['es', 'gato'])).toBeUndefined();
    expect(await getDefinition('es', 'casa', 'wiktionary:2')).toEqual(entry('casa'));
    expect(await getDefinition('es', 'perro', 'custom:https://example.org/{word}')).toEqual(entry('perro'));
  });

  it('makes the pass once per device', async () => {
    await deleteDefinitionsFrom(['wiktionary']);
    await putDefinition('es', 'libro', 'wiktionary', entry('libro'));
    await deleteDefinitionsFrom(['wiktionary']);
    expect(await getDefinition('es', 'libro', 'wiktionary')).toEqual(entry('libro'));
  });
});
