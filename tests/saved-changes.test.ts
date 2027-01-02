/** What changed since the last backup counts phrases and notes too: Backups said "All your words are in it" after a phrase was saved (28 Dec 2026). */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { backupMade } from '../src/app/backup-reminder';
import { BACKUP_REMINDER_KEY, countsText, savedChanges } from '../src/app/backup-tally';
import { backupNotes } from '../src/app/backup-settings';
import '../src/app/saved-changes';
import { notes } from '../src/notes/notes';
import type { SavedPhrase } from '../src/phrases/db';
import { phraseStore, setPhraseNote } from '../src/phrases/store';
import { vocabulary } from '../src/vocab/vocabulary';

const phrase: SavedPhrase = { language: 'es', id: 'sin embargo', text: 'sin embargo', words: ['sin', 'embargo'], translation: null, sentence: null, book: null, level: 1, saved: '2026-12-01T10:00:00.000Z' };
const changed = () => countsText(savedChanges());

describe('what changed since the last backup', () => {
  beforeEach(async () => {
    backupNotes.value = true;
    await phraseStore.remove('es', phrase.id);
    await notes.set('es', 'casa', '');
    backupMade();
  });

  it('counts a phrase saved, given another level or removed', async () => {
    await phraseStore.put(phrase);
    expect(changed()).toBe('1 phrase');
    backupMade();
    expect(changed()).toBe('');
    await phraseStore.put({ ...phrase, level: 2 });
    expect(changed()).toBe('1 phrase');
    await phraseStore.put(phrase);
    expect(changed()).toBe('');
    await phraseStore.remove('es', phrase.id);
    expect(changed()).toBe('1 phrase');
  });

  it('does not count what HiLight looks up by itself, and counts a definition the reader writes', async () => {
    await phraseStore.put(phrase);
    backupMade();
    await phraseStore.put({ ...phrase, translation: 'however', definition: { text: 'nevertheless', from: 'dictionary' } });
    expect(changed()).toBe('');
    await phraseStore.put({ ...phrase, definition: { text: 'but', from: 'yours' } });
    expect(changed()).toBe('1 phrase');
  });

  it('counts notes on words and on phrases, unless notes are left out of backups', async () => {
    await phraseStore.put(phrase);
    backupMade();
    await notes.set('es', 'casa', 'a house');
    await setPhraseNote(phraseStore, 'es', phrase.id, 'from the first chapter');
    expect(changed()).toBe('2 notes');
    backupNotes.value = false;
    expect(changed()).toBe('');
    // That backup had no notes in it, so they count again once notes are included.
    backupMade();
    backupNotes.value = true;
    expect(changed()).toBe('2 notes');
  });

  it('counts a word once, whichever of its forms were marked', async () => {
    await vocabulary.set('es', [{ word: 'abrió', level: 1 }, { word: 'abrir', level: 1 }]);
    vi.spyOn(vocabulary, 'levelWord').mockImplementation((_language, word) => (word === 'abrió' ? 'abrir' : word));
    expect(changed()).toBe('1 word');
    vi.restoreAllMocks();
    await vocabulary.set('es', [{ word: 'abrió', level: 0 }, { word: 'abrir', level: 0 }]);
  });

  it('finds the phrases and notes saved after a backup by a version that counted only words', async () => {
    await phraseStore.put(phrase);
    await phraseStore.put({ ...phrase, id: 'de nuevo', text: 'de nuevo', words: ['de', 'nuevo'], saved: '2026-12-20T10:00:00.000Z' });
    await notes.set('es', 'casa', 'a house');
    localStorage.setItem(BACKUP_REMINDER_KEY, JSON.stringify({ changed: 2, words: {}, reminded: 0, savedAt: Date.UTC(2026, 11, 10) }));
    vi.resetModules();
    const later = await import('../src/app/backup-tally');
    await import('../src/app/saved-changes');
    await vi.waitFor(() => expect(later.countsText(later.savedChanges())).toBe('2 words, 1 phrase and 1 note'));
    await phraseStore.remove('es', 'de nuevo');
  });
});
