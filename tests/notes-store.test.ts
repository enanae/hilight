// Notes on words (src/notes/store.ts): kept under the word's dictionary form, following it when it changes.
import { beforeEach, describe, expect, it } from 'vitest';
import { closeNoteDatabase, getNotes } from '../src/notes/db';
import { cleanNote, createNoteStore, joinNotes, type NoteForms } from '../src/notes/store';

/** Dictionary forms known so far, and the listeners told when one becomes known. */
function fakeForms(known: Record<string, string> = {}) {
  const forms = new Map(Object.entries(known));
  const listeners = new Set<(language: string, words: string[], all?: boolean) => void>();
  const api: NoteForms & { learn(word: string, form: string): void } = {
    keyOf: (_language, word) => forms.get(word) ?? word,
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    learn(word, form) {
      forms.set(word, form);
      for (const listener of listeners) listener('es', [word]);
    },
  };
  return api;
}

const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

beforeEach(async () => {
  await closeNoteDatabase();
  indexedDB.deleteDatabase('hilight-notes');
});

describe('notes on words', () => {
  it('a note written on "mostraba" is kept under "mostrar" and shows on "mostró"; it survives a reload', async () => {
    const forms = fakeForms({ mostraba: 'mostrar', mostró: 'mostrar' });
    const store = createNoteStore(forms);
    await store.set('es', 'mostraba', '  shown, as in "no signs"  ');
    expect(store.get('es', 'mostró')).toBe('shown, as in "no signs"');
    expect(store.list('es').map((n) => n.word)).toEqual(['mostrar']);

    const again = createNoteStore(forms);
    await again.load('es');
    expect(again.get('es', 'mostró')).toBe('shown, as in "no signs"');
  });

  it('empty text removes the note', async () => {
    const store = createNoteStore(fakeForms());
    await store.set('es', 'casa', 'house');
    expect(await store.set('es', 'casa', '   ')).toBe('house');
    expect(store.get('es', 'casa')).toBeNull();
    expect(await getNotes('es')).toEqual([]);
  });

  it('follows the word when its dictionary form becomes known, joined to a note already there', async () => {
    const forms = fakeForms();
    const store = createNoteStore(forms);
    await store.set('es', 'mostraba', 'from the book');
    await store.set('es', 'mostrar', 'to show');
    forms.learn('mostraba', 'mostrar');
    await settle();
    expect(store.list('es')).toMatchObject([{ word: 'mostrar', text: 'to show\nfrom the book' }]);
    expect(store.get('es', 'mostraba')).toBe('to show\nfrom the book');
    const stored = await getNotes('es');
    expect(stored.map((n) => n.word)).toEqual(['mostrar']);
  });

  it('moves notes whose form became known since they were written when the language is read', async () => {
    await createNoteStore(fakeForms()).set('es', 'casas', 'plural');
    const store = createNoteStore(fakeForms({ casas: 'casa' }));
    await store.load('es');
    expect(store.list('es')).toMatchObject([{ word: 'casa', text: 'plural' }]);
  });

  it('moves a note to a dictionary form given by hand, and back', async () => {
    const store = createNoteStore(fakeForms());
    await store.set('es', 'dragen', 'the dragging');
    await store.move('es', 'dragen', 'drage');
    expect(store.list('es')).toMatchObject([{ word: 'drage', text: 'the dragging' }]);
    await store.move('es', 'drage', 'dragen');
    expect(store.list('es')).toMatchObject([{ word: 'dragen', text: 'the dragging' }]);
  });

  it('joins two notes without losing either, and keeps one text once', () => {
    expect(joinNotes('to show', 'to point out')).toBe('to show\nto point out');
    expect(joinNotes('to show', 'to show')).toBe('to show');
    expect(joinNotes('to show, display', 'display')).toBe('to show, display');
    expect(joinNotes('', 'x')).toBe('x');
  });

  it('a restored note is joined to the note here, both texts kept when they differ', async () => {
    const store = createNoteStore(fakeForms({ mostraba: 'mostrar' }));
    await store.set('es', 'mostrar', 'to show');
    const taken = await store.importRows([
      { language: 'es', word: 'mostraba', text: 'in "no mostraba señales"', updated: '2026-11-30T10:00:00.000Z' },
      { language: 'es', word: 'casa', text: 'house', updated: '2026-11-30T10:00:00.000Z' },
      { language: 'es', word: 'mostrar', text: 'to show' },
      { language: 'es', word: '', text: 'no word' },
      { nonsense: true },
    ]);
    expect(taken).toBe(2);
    expect(store.get('es', 'mostraba')).toBe('to show\nin "no mostraba señales"');
    expect(store.get('es', 'casa')).toBe('house');
  });

  it('cleans rows: no language, no word or no text is not a note', () => {
    expect(cleanNote({ language: 'es', word: 'casa', text: ' x ' })).toMatchObject({ language: 'es', word: 'casa', text: 'x' });
    expect(cleanNote({ language: 'es', word: 'casa', text: '   ' })).toBeNull();
    expect(cleanNote({ language: 'es', text: 'x' })).toBeNull();
    expect(cleanNote('x')).toBeNull();
  });
});
