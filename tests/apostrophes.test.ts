// "don’t" and "don't" are one saved word, kept under the straight apostrophe (product owner, 7 Dec 2026).
import { IDBFactory } from 'fake-indexeddb';
import { beforeEach, describe, expect, it } from 'vitest';
import { normalizeWord } from '../src/text/tokenizer';
import { straightApostrophes } from '../src/text/apostrophes';
import { apostropheJoins, withStraightApostrophes } from '../src/vocab/apostrophes';
import type { Level } from '../src/types';

const rank = (level: Level) => level;

describe('word keys', () => {
  it('make every apostrophe the straight one, in every language', () => {
    expect(normalizeWord('Don’t', 'en')).toBe("don't");
    expect(normalizeWord("don't", 'en')).toBe("don't");
    expect(normalizeWord('aujourd’hui', 'fr')).toBe("aujourd'hui");
    expect(normalizeWord('mezzʼora', 'it')).toBe("mezz'ora");
    expect(normalizeWord('don‘t', 'en')).toBe("don't");
    expect(normalizeWord('’t', 'nl')).toBe("'t");
  });

  it('leave an opening quote that is not inside a word', () => {
    expect(straightApostrophes('‘Look,’ she said')).toBe("‘Look,' she said");
  });
});

describe('joining the two spellings', () => {
  it('keeps the level the reader set last', () => {
    const joins = apostropheJoins([{ word: "don't", level: 1, changed: 100 }, { word: 'don’t', level: 3, changed: 200 }, { word: 'chat', level: 2 }], rank);
    expect(joins).toEqual([{ word: "don't", from: ['don’t'], row: { word: "don't", level: 3, changed: 200 }, keptFrom: 'don’t' }]);
  });

  it('keeps the level further along when neither has a date, and a level with a date over one without', () => {
    expect(apostropheJoins([{ word: "l'eau", level: 4 }, { word: 'l’eau', level: 2 }], rank)[0]!.row).toEqual({ word: "l'eau", level: 4 });
    expect(apostropheJoins([{ word: "l'eau", level: 4 }, { word: 'l’eau', level: 2, changed: 5 }], rank)[0]!.row).toEqual({ word: "l'eau", level: 2, changed: 5 });
  });

  it('moves a word saved only under the other apostrophe', () => {
    expect(apostropheJoins([{ word: 'aujourd’hui', level: 2 }], rank)).toEqual([{ word: "aujourd'hui", from: ['aujourd’hui'], row: { word: "aujourd'hui", level: 2 }, keptFrom: 'aujourd’hui' }]);
  });

  it('makes the rows of an older file one row per word', () => {
    expect(withStraightApostrophes([{ word: 'don’t', level: 2, changed: 9 }, { word: "don't", level: 1, changed: 3 }, { word: 'cat', level: 1 }], rank)).toEqual([
      { word: "don't", level: 2, changed: 9 },
      { word: 'cat', level: 1 },
    ]);
  });
});

describe('in the app', () => {
  beforeEach(async () => {
    const { closeDatabases } = await import('../src/vocab/db');
    await closeDatabases();
    indexedDB = new IDBFactory();
    localStorage.clear();
  });

  it('joins saved words, notes, practice and phrases once, with an undo that puts everything back', async () => {
    const { putWords } = await import('../src/vocab/db');
    const { vocabulary } = await import('../src/vocab/vocabulary');
    const { notes } = await import('../src/notes/notes');
    const { phraseStore } = await import('../src/phrases/store');
    const { records, saveRecord, PRACTICE_KEY } = await import('../src/practice/store');
    const { placedMessage } = await import('../src/app/state');
    const { joinApostropheSpellings, APOSTROPHES_JOINED_KEY } = await import('../src/app/join-apostrophes');
    await putWords([
      { language: 'en', word: "don't", level: 1, changed: 1000 },
      { language: 'en', word: 'don’t', level: 3, changed: 2000 },
      { language: 'en', word: 'it’s', level: 2 },
    ]);
    await notes.set('en', 'don’t', 'do not');
    await notes.set('en', "don't", 'short');
    saveRecord('en', 'don’t', { box: 2, due: 50 });
    saveRecord('en', "don't", { box: 1, due: 10 });
    const phrase = { language: 'en', id: 'don’t worry', text: 'don’t worry', words: ['don’t', 'worry'], translation: null, sentence: null, book: null, level: 2 as Level, saved: '2026-01-01T00:00:00.000Z' };
    await phraseStore.put(phrase);
    // Not before the language's dictionary forms are final (no level moves before then).
    expect(await joinApostropheSpellings('en')).toBe(0);
    const { settleFormTable } = await import('../src/forms/registry');
    settleFormTable('en');
    const notesBefore = notes.list('en');
    const practiceBefore = records('en', PRACTICE_KEY);

    expect(await joinApostropheSpellings('en')).toBe(1);
    expect(vocabulary.level('en', "don't")).toBe(3);
    expect(vocabulary.changedAt('en', "don't")).toBe(2000);
    expect(vocabulary.level('en', "it's")).toBe(2);
    expect(vocabulary.saved('en').map((w) => w.word).sort()).toEqual(["don't", "it's"]);
    expect(notes.get('en', "don't")).toBe('short\ndo not');
    expect(records('en')["don't"]).toEqual({ box: 2, due: 50 });
    expect(records('en')['don’t']).toBeUndefined();
    expect(phraseStore.get('en', "don't worry")?.words).toEqual(["don't", 'worry']);
    expect(phraseStore.get('en', 'don’t worry')).toBeUndefined();
    expect(placedMessage.value?.place).toBe('what-changed');
    expect(placedMessage.value?.message).toBe('Joined 1 word written with different apostrophes (“don\'t”)');
    expect(localStorage.getItem(APOSTROPHES_JOINED_KEY)).toContain('"en"');

    await placedMessage.value!.undo!();
    expect(vocabulary.saved('en').sort((a, b) => a.word.localeCompare(b.word))).toEqual([
      { word: "don't", level: 1 },
      { word: 'don’t', level: 3 },
      { word: 'it’s', level: 2 },
    ]);
    expect(vocabulary.changedAt('en', "don't")).toBe(1000);
    expect(vocabulary.changedAt('en', 'don’t')).toBe(2000);
    expect(vocabulary.changedAt('en', 'it’s')).toBeUndefined();
    expect(notes.list('en').sort((a, b) => a.word.localeCompare(b.word))).toEqual(notesBefore.sort((a, b) => a.word.localeCompare(b.word)));
    expect(records('en', PRACTICE_KEY)).toEqual(practiceBefore);
    expect(phraseStore.get('en', 'don’t worry')).toEqual(phrase);
    expect(phraseStore.get('en', "don't worry")).toBeUndefined();

    // Once only.
    expect(await joinApostropheSpellings('en')).toBe(0);
    expect(vocabulary.level('en', 'don’t')).toBe(3);
  });

  it('maps an older backup’s apostrophes to the straight one', async () => {
    const { vocabulary } = await import('../src/vocab/vocabulary');
    const { notes } = await import('../src/notes/notes');
    const { phraseStore } = await import('../src/phrases/store');
    await vocabulary.importRows([
      { language: 'fr', word: 'aujourd’hui', level: 2, changed: 10 },
      { language: 'fr', word: "aujourd'hui", level: 1, changed: 5 },
    ]);
    await vocabulary.load('fr');
    expect(vocabulary.saved('fr')).toEqual([{ word: "aujourd'hui", level: 2 }]);
    expect(vocabulary.changedAt('fr', "aujourd'hui")).toBe(10);
    await notes.importRows([{ language: 'fr', word: 'aujourd’hui', text: 'today' }]);
    expect(notes.list('fr').map((n) => n.word)).toEqual(["aujourd'hui"]);
    await phraseStore.importRows([{ language: 'fr', text: 'c’est ça', words: ['c’', 'est', 'ça'], translation: null, sentence: null, book: null, level: 1 }]);
    expect(phraseStore.list('fr').map((p) => p.id)).toEqual(["c' est ça"]);
  });
});
