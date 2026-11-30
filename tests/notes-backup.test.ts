// Notes and the cards of words in phrases in a backup: a round trip keeps them, an older file still restores, and a restore merges.
import { beforeEach, describe, expect, it } from 'vitest';
import { describeRestore, makeBackup, restoreBackup } from '../src/app/backup';
import { notes } from '../src/notes/notes';
import { PHRASE_WORD_CARDS_KEY, PHRASE_WORD_PRACTICE_KEY, phraseWordCards } from '../src/practice/phrase-words';
import { phraseStore, setPhraseNote, type SavedPhrase } from '../src/phrases/store';
import { vocabulary } from '../src/vocab/vocabulary';

const PHRASE: SavedPhrase = {
  language: 'es',
  id: 'no mostraba señales',
  text: 'no mostraba señales',
  words: ['no', 'mostraba', 'señales'],
  translation: 'showed no signs',
  sentence: null,
  book: null,
  level: 1,
  saved: '2026-11-30T10:00:00.000Z',
};

const RECORD = { box: 2, due: Date.UTC(2026, 11, 3) };

async function clearNotes(): Promise<void> {
  for (const lang of ['es', 'fr']) {
    await notes.load(lang);
    for (const row of notes.list(lang)) await notes.set(lang, row.word, '');
  }
  await phraseStore.load('es');
  for (const row of phraseStore.list('es')) await phraseStore.remove('es', row.id);
  localStorage.clear();
  phraseWordCards.value = ['gap', 'side'];
}

beforeEach(clearNotes);

describe('notes in a backup', () => {
  it('a round trip keeps word notes, phrase notes, the cards\' records and their setting', async () => {
    await notes.set('es', 'casa', 'house, also home');
    await phraseStore.put(PHRASE);
    await setPhraseNote(phraseStore, 'es', PHRASE.id, 'said of an empty room');
    phraseWordCards.value = ['meaning'];
    localStorage.setItem(PHRASE_WORD_PRACTICE_KEY, JSON.stringify({ es: { 'gap\nmostrar\nno mostraba señales': RECORD } }));

    const file = JSON.parse(JSON.stringify(await makeBackup()));
    expect(file.notes).toEqual([expect.objectContaining({ language: 'es', word: 'casa', text: 'house, also home' })]);
    expect(file.phrases[0].note).toBe('said of an empty room');
    expect(file.phraseWordPractice).toEqual({ es: { 'gap\nmostrar\nno mostraba señales': RECORD } });
    expect(file.settings.practicePhraseWordCards).toBe('meaning');

    await clearNotes();
    const summary = await restoreBackup(file);
    expect(notes.get('es', 'casa')).toBe('house, also home');
    expect(phraseStore.get('es', PHRASE.id)?.note).toBe('said of an empty room');
    expect(JSON.parse(localStorage.getItem(PHRASE_WORD_PRACTICE_KEY)!)).toEqual({ es: { 'gap\nmostrar\nno mostraba señales': RECORD } });
    expect(phraseWordCards.value).toEqual(['meaning']);
    expect(localStorage.getItem(PHRASE_WORD_CARDS_KEY)).toBe('meaning');
    expect(summary.notes).toBe(1);
    expect(describeRestore(summary)).toContain('1 note');
  });

  it('a restore merges: a different note on the same word or phrase keeps both texts, other notes stay', async () => {
    await notes.set('es', 'casa', 'house');
    await notes.set('es', 'perro', 'dog');
    await phraseStore.put({ ...PHRASE, note: 'here' });
    await restoreBackup({
      app: 'hilight',
      backup: 1,
      created: '',
      words: [],
      phrases: [{ ...PHRASE, note: 'from the other phone' }],
      notes: [
        { language: 'es', word: 'casa', text: 'home', updated: '2026-11-29T00:00:00.000Z' },
        { language: 'xx', word: 'casa', text: 'not a language of the app' },
      ],
      settings: {},
    });
    expect(notes.get('es', 'casa')).toBe('house\nhome');
    expect(notes.get('es', 'perro')).toBe('dog');
    expect(phraseStore.get('es', PHRASE.id)?.note).toBe('here\nfrom the other phone');
  });

  it('a backup from before notes restores and leaves the notes here as they were', async () => {
    await notes.set('es', 'casa', 'house');
    const summary = await restoreBackup({ app: 'hilight', backup: 1, created: '', words: [{ language: 'es', word: 'mesa', level: 1 }], phrases: [PHRASE], settings: {} });
    expect(summary).toMatchObject({ kind: 'backup', words: 1, phrases: 1, notes: 0 });
    expect(notes.get('es', 'casa')).toBe('house');
    expect(phraseStore.get('es', PHRASE.id)?.note).toBeUndefined();
    await vocabulary.set('es', [{ word: 'mesa', level: 0 }]);
  });

  it('a note changes no level, and a word without a level can have one', async () => {
    await vocabulary.load('es');
    const before = vocabulary.saved('es');
    await notes.set('es', 'ventana', 'window');
    expect(vocabulary.level('es', 'ventana')).toBe(0);
    expect(vocabulary.saved('es')).toEqual(before);
    await vocabulary.set('es', [{ word: 'ventana', level: 1 }]);
    await notes.set('es', 'ventana', 'a window, not a door');
    expect(vocabulary.level('es', 'ventana')).toBe(1);
    expect(notes.get('es', 'ventana')).toBe('a window, not a door');
    await vocabulary.set('es', [{ word: 'ventana', level: 0 }]);
    expect(notes.get('es', 'ventana')).toBe('a window, not a door');
  });
});
