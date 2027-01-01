// Two tabs of the app: a note written or a phrase saved in one is in the other too, so neither writes over it.
import { describe, expect, it, vi } from 'vitest';
import { createNoteStore, type NoteChange } from '../src/notes/store';
import { createPhraseStore, type PhraseChange, type SavedPhrase } from '../src/phrases/store';

const PHRASE: SavedPhrase = { language: 'es', id: 'casa blanca', text: 'casa blanca', words: ['casa', 'blanca'], translation: 'white house', sentence: null, book: null, level: 1, saved: '2026-12-25T10:00:00.000Z' };

describe('notes in two tabs', () => {
  it('a note written in one is shown in the other, told apart from its own changes, and gone there when removed', async () => {
    const [a, b] = [createNoteStore(undefined, 'notes-two-tabs'), createNoteStore(undefined, 'notes-two-tabs')];
    await b.load('es');
    const heard: NoteChange[] = [];
    b.subscribe((change) => heard.push(change));
    await a.set('es', 'casa', 'house');
    await vi.waitFor(() => expect(b.get('es', 'casa')).toBe('house'));
    expect(heard).toEqual([{ language: 'es', words: ['casa'], elsewhere: true }]);
    await a.set('es', 'casa', '');
    await vi.waitFor(() => expect(b.get('es', 'casa')).toBeNull());
  });
});

describe('phrases in two tabs', () => {
  it('a phrase saved in one is in the list, and so in the backup, of the other; what is not a phrase is passed over', async () => {
    const [a, b] = [createPhraseStore('phrases-two-tabs'), createPhraseStore('phrases-two-tabs')];
    await b.load('es');
    const heard: PhraseChange[] = [];
    b.subscribe((change) => heard.push(change));
    const older = new BroadcastChannel('phrases-two-tabs');
    for (const message of ['a phrase', null, { language: 'es' }]) older.postMessage(message);
    older.close();
    await a.put(PHRASE);
    await vi.waitFor(() => expect(b.exportRows('es')).toEqual([PHRASE]));
    expect(heard).toEqual([{ language: 'es', ids: ['casa blanca'], elsewhere: true }]);
  });
});
