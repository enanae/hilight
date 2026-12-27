/**
 * A note typed in the very moment the page is left: Safari drops a save into a database that only begins then (iPhone
 * simulator, 26 Dec 2026), so the next page stores it. Here the databases drop every write while the page is left.
 */
import { IDBFactory } from 'fake-indexeddb';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { closeNoteDatabase, getAllNotes } from '../src/notes/db';
import { whereNoteWasLeft } from '../src/notes/note-left';
import { createNoteStore } from '../src/notes/store';
import { storeNoteLeft } from '../src/app/store-note-left';
import { createPhraseStore, setPhraseNote, type SavedPhrase } from '../src/phrases/store';
import { connectionLost } from '../src/storage';

const go = (type: 'pagehide' | 'pageshow') => window.dispatchEvent(new Event(type));
const pause = () => new Promise((done) => setTimeout(done, 20));

const never = new Promise(() => {});

/** Leave the page as Safari does: a write begun from now on is never made and never answered. */
function leavePage(): void {
  go('pagehide');
  vi.spyOn(IDBObjectStore.prototype, 'put').mockImplementation(() => never as never);
  vi.spyOn(IDBObjectStore.prototype, 'delete').mockImplementation(() => never as never);
}

/** The page opened anew: nothing of the one before runs in it. */
function openAnew(): void {
  vi.restoreAllMocks();
  go('pageshow');
}

const phrase: SavedPhrase = { language: 'es', id: 'echar de menos', text: 'echar de menos', words: ['echar', 'de', 'menos'], translation: null, sentence: null, book: null, level: 1, saved: '2026-12-01T00:00:00.000Z' };

beforeEach(async () => {
  localStorage.clear();
  await closeNoteDatabase();
  connectionLost();
  indexedDB = new IDBFactory();
});
afterEach(openAnew);

describe('a note typed as the page is left', () => {
  async function typeAsLeft(text: string, before?: string): Promise<void> {
    const notes = createNoteStore();
    await notes.load('es');
    if (before) await notes.set('es', 'casa', before);
    leavePage();
    void notes.set('es', 'casa', text);
    await pause();
    openAnew();
  }

  it('is stored by the next page', async () => {
    await typeAsLeft('house');
    expect(await getAllNotes()).toEqual([]);
    const anew = createNoteStore();
    await anew.load('es');
    expect(anew.get('es', 'casa')).toBe('house');
    expect((await getAllNotes()).map(({ word, text }) => [word, text])).toEqual([['casa', 'house']]);
  });

  it('replaces the note as it was before, and a note emptied as the page was left is removed', async () => {
    await typeAsLeft('a house', 'house');
    await createNoteStore().load('es');
    expect((await getAllNotes()).map(({ text }) => text)).toEqual(['a house']);
    await typeAsLeft('', 'home');
    await createNoteStore().load('es');
    expect(await getAllNotes()).toEqual([]);
  });

  it('is stored as typed last when the page was left twice', async () => {
    const notes = createNoteStore();
    await notes.load('es');
    for (const text of ['house', 'house, home']) {
      leavePage();
      void notes.set('es', 'casa', text);
      await pause();
      // Back to the page the note was typed in: its first save was dropped.
      openAnew();
    }
    await createNoteStore().load('es');
    expect((await getAllNotes()).map(({ text }) => text)).toEqual(['house, home']);
  });

  it('does not come back once it was removed, or over one written since', async () => {
    await typeAsLeft('house');
    const anew = createNoteStore();
    await anew.load('es');
    await anew.set('es', 'casa', '');
    await createNoteStore().load('es');
    expect(await getAllNotes()).toEqual([]);

    await typeAsLeft('house');
    // Written by a page that had read the notes before the first one was left.
    await anew.set('es', 'casa', 'home');
    await createNoteStore().load('es');
    await anew.set('es', 'casa', '');
    await createNoteStore().load('es');
    expect(await getAllNotes()).toEqual([]);
  });

  it('does not come back when it was changed and removed in the page it was left from, shown again', async () => {
    const notes = createNoteStore();
    await notes.load('es');
    leavePage();
    void notes.set('es', 'casa', 'house');
    await pause();
    openAnew();
    await notes.set('es', 'casa', 'home');
    await notes.set('es', 'casa', '');
    await createNoteStore().load('es');
    expect(await getAllNotes()).toEqual([]);
  });

  it('is stored at the start of the next page, whatever language is read there', async () => {
    await typeAsLeft('house');
    await storeNoteLeft();
    expect((await getAllNotes()).map(({ text }) => text)).toEqual(['house']);
    expect(whereNoteWasLeft()).toBeNull();
  });

  it('is kept for the notes of its own language, and goes under a dictionary form learned meanwhile', async () => {
    const notes = createNoteStore();
    await notes.load('es');
    leavePage();
    void notes.set('es', 'casas', 'houses');
    await pause();
    openAnew();
    const anew = createNoteStore({ keyOf: (_, word) => (word === 'casas' ? 'casa' : word) });
    await anew.load('fr');
    await anew.load('es');
    expect((await getAllNotes()).map(({ language, word, text }) => [language, word, text])).toEqual([['es', 'casa', 'houses']]);
  });

  it('is not left for the next page when it was saved in time', async () => {
    const notes = createNoteStore();
    await notes.set('es', 'casa', 'house');
    expect(localStorage.getItem('hilight-note-left')).toBeNull();
    // Saved after all as the page was left, then removed in the page shown again.
    go('pagehide');
    await notes.set('es', 'casa', 'home');
    go('pageshow');
    await notes.set('es', 'casa', '');
    await createNoteStore().load('es');
    expect(await getAllNotes()).toEqual([]);
  });

  it('is stored with its phrase as typed last when the page was left twice', async () => {
    const phrases = createPhraseStore();
    await phrases.put(phrase);
    for (const text of ['to miss', 'to miss someone']) {
      leavePage();
      void setPhraseNote(phrases, 'es', phrase.id, text);
      await pause();
      openAnew();
    }
    const anew = createPhraseStore();
    await anew.load('es');
    expect(anew.get('es', phrase.id)).toEqual({ ...phrase, note: 'to miss someone' });
  });

  it('is stored with its phrase, and only with a phrase still saved', async () => {
    const phrases = createPhraseStore();
    await phrases.put(phrase);
    leavePage();
    void setPhraseNote(phrases, 'es', phrase.id, 'to miss');
    await pause();
    openAnew();
    const anew = createPhraseStore();
    await anew.load('es');
    expect(anew.get('es', phrase.id)).toEqual({ ...phrase, note: 'to miss' });

    leavePage();
    void setPhraseNote(anew, 'es', phrase.id, 'to long for');
    await pause();
    openAnew();
    const other = createPhraseStore();
    indexedDB = new IDBFactory();
    connectionLost();
    await other.load('es');
    expect(other.list('es')).toEqual([]);
  });
});
