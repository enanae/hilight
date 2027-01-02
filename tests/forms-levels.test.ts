// One status for all forms of a word (sprint F1): a level belongs to the dictionary form where one is known.
import { IDBFactory } from 'fake-indexeddb';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import * as db from '../src/vocab/db';
import { closeDatabases, getWords, putWords } from '../src/vocab/db';
import { LONGEST_BEFORE_FORMS_COPY, MOST_STORED_WITH_BEFORE_FORMS } from '../src/vocab/before-forms';
import { createVocabulary, undoSet } from '../src/vocab/vocabulary';
import { createFormStore, entryForms } from '../src/phrases/forms';
import { moveRecords, records, saveRecord } from '../src/practice/store';
import type { Level, VocabChange } from '../src/types';

beforeEach(async () => {
  await closeDatabases();
  indexedDB = new IDBFactory();
  localStorage.clear();
});

/** A forms store reading the given cached forms, and the vocabulary that follows it. */
function setUp(cached: Record<string, Record<string, string>> = {}, rank?: (level: Level) => number, left?: (language: string) => ReadonlySet<string>) {
  const written: [string, string, string | null][] = [];
  const store = createFormStore({
    read: async (language) => new Map(Object.entries(cached[language] ?? {})),
    write: async (language, lemmas) => {
      for (const [word, lemma] of lemmas) written.push([language, word, lemma]);
    },
  });
  const vocab = createVocabulary({ forms: store, ...(rank && { rank }), ...(left && { left }) });
  const changes: VocabChange[] = [];
  vocab.subscribe((change) => changes.push(change));
  return { store, vocab, changes, written };
}

const storedRows = async (language: string) => Object.fromEntries((await getWords(language)).map((row) => [row.word, row.level]));

describe('a level set on any form', () => {
  it('belongs to the dictionary form, and every known form shows it', async () => {
    const { vocab, changes, written } = setUp({ nb: { dragen: 'drage', dragene: 'drage' } });
    await vocab.load('nb');
    await vocab.set('nb', [{ word: 'dragen', level: 1 }]);
    expect(vocab.level('nb', 'drage')).toBe(1);
    expect(vocab.level('nb', 'dragen')).toBe(1);
    expect(vocab.level('nb', 'dragene')).toBe(1);
    expect(vocab.levelWord('nb', 'dragen')).toBe('drage');
    expect(vocab.saved('nb')).toEqual([{ word: 'drage', level: 1 }]);
    expect(await storedRows('nb')).toEqual({ drage: 1 });
    // The reader repaints the forms the change names: the stored row and the forms that show it.
    expect(changes.at(-1)).toEqual({ language: 'nb', entries: [{ word: 'drage', level: 1 }], before: [{ word: 'drage', level: 0 }], forms: ['dragen', 'dragene'] });
    // The form was already in the lemma cache; nothing more is written.
    expect(written).toEqual([]);
  });

  it('keeps a level of its own when its dictionary form is not known', async () => {
    const { vocab } = setUp();
    await vocab.set('nb', [{ word: 'hus', level: 2 }]);
    expect(vocab.level('nb', 'hus')).toBe(2);
    expect(vocab.levelWord('nb', 'hus')).toBe('hus');
    expect(await storedRows('nb')).toEqual({ hus: 2 });
  });

  it('is kept by languages with word data and by joined words and names as before', async () => {
    // The app's forms (level-forms.ts) leave these words out of the forms store they wrap.
    const { levelForms } = await import('../src/vocab/level-forms');
    const { forms } = await import('../src/phrases/forms');
    const { setCorrections } = await import('../src/text/corrections');
    forms.learn('ja', '食べた', '食べる');
    expect(levelForms.formOf('ja', '食べた')).toBe('食べた');
    forms.learn('en', 'ice cream', 'cream');
    forms.learn('en', 'roses', 'rose');
    setCorrections('en', { joins: ['ice cream'], splits: [], forms: [], names: ['roses'] });
    expect(levelForms.formOf('en', 'ice cream')).toBe('ice cream');
    expect(levelForms.formOf('en', 'roses')).toBe('roses');
    expect(levelForms.formsOf('en', 'rose')).toEqual([]);
    setCorrections('en', null);
    expect(levelForms.formOf('en', 'roses')).toBe('rose');
  });

  it('is undone row by row: an undo puts back exactly the rows it changed', async () => {
    const { vocab, store } = setUp();
    await vocab.set('es', [{ word: 'podo', level: 2 }]);
    // podo stays apart while its form is unknown; a set after that is undone row by row.
    store.learn('es', 'podemos', 'poder');
    const previous = await vocab.set('es', [{ word: 'podemos', level: 1 }]);
    expect(previous).toEqual([{ word: 'poder', level: 0 }]);
    await undoSet(vocab, 'es', previous)();
    expect(vocab.saved('es')).toEqual([{ word: 'podo', level: 2 }]);
  });
});

describe('a dictionary form that arrives later', () => {
  it('moves the form\'s level to it, stores the form, and tells the page which forms changed', async () => {
    const { vocab, store, changes, written } = setUp();
    await vocab.set('es', [{ word: 'podo', level: 1 }]);
    store.learn('es', 'podo', 'poder');
    expect(vocab.level('es', 'poder')).toBe(1);
    expect(vocab.level('es', 'podo')).toBe(1);
    await vi.waitFor(async () => expect(await storedRows('es')).toEqual({ poder: 1 }));
    expect(changes.at(-1)).toMatchObject({ entries: [{ word: 'poder', level: 1 }, { word: 'podo', level: 0 }], moved: [{ from: 'podo', to: 'poder' }], merged: [] });
    // Learned from an entry without keeping it: kept now, so that podo still shows poder's level after a reload.
    await vi.waitFor(() => expect(written).toContainEqual(['es', 'podo', 'poder']));
  });

  it('gives a form with no level of its own its word\'s level, quietly', async () => {
    const { vocab, store, changes } = setUp();
    await vocab.set('es', [{ word: 'poder', level: 2 }]);
    const before = changes.length;
    store.learn('es', 'puedo', 'poder');
    expect(vocab.level('es', 'puedo')).toBe(2);
    expect(changes.slice(before)).toEqual([{ language: 'es', entries: [], forms: ['puedo'] }]);
    // A form whose level does not change says nothing.
    store.learn('es', 'pudo', 'pudrir');
    expect(changes.length).toBe(before + 1);
  });
});

describe('words saved before levels followed dictionary forms', () => {
  it('are read as they were while their dictionary form is not known', async () => {
    await putWords([{ language: 'es', word: 'casas', level: 2 }]);
    const { vocab } = setUp();
    await vocab.load('es');
    expect(vocab.level('es', 'casas')).toBe(2);
    expect(vocab.saved('es')).toEqual([{ word: 'casas', level: 2 }]);
  });

  it('move to the dictionary form on loading; forms at different levels join at once, with one undo (Ane, 10 Dec)', async () => {
    await putWords([
      { language: 'es', word: 'casa', level: 1 },
      { language: 'es', word: 'casas', level: 2 },
      { language: 'es', word: 'mostraba', level: 1 },
    ]);
    const { vocab, changes } = setUp({ es: { casas: 'casa', mostraba: 'mostrar' } });
    await vocab.load('es');
    // HiLight found casas to be a form of casa: of two levels with no date, the one further along wins.
    expect(vocab.apart('es')).toEqual([]);
    expect(vocab.level('es', 'casa')).toBe(2);
    expect(vocab.level('es', 'casas')).toBe(2);
    expect(vocab.level('es', 'mostrar')).toBe(1);
    expect(await storedRows('es')).toEqual({ casa: 2, mostrar: 1 });
    const merge = changes.find((change) => change.merged && change.merged.length > 0)!;
    expect(merge.merged).toEqual([{ word: 'casa', level: 2, before: [{ word: 'casa', level: 1 }, { word: 'casas', level: 2 }], forms: ['casas'], kept: 'further' }]);
  });

  it('keep the level the reader set last, also when it is further back (story KW2, R20 L2)', async () => {
    await putWords([
      // The reader lowered casa after casas was Known: casa's level was set last.
      { language: 'es', word: 'casa', level: 1, changed: 2000 },
      { language: 'es', word: 'casas', level: 2, changed: 1000 },
      // Only one of these was set by the reader: it wins over the one further along.
      { language: 'es', word: 'mostraba', level: 1, changed: 500 },
      { language: 'es', word: 'mostrar', level: 2 },
    ]);
    const { vocab, changes } = setUp({ es: { casas: 'casa', mostraba: 'mostrar' } });
    await vocab.load('es');
    await vocab.matchForms('es', ['casa', 'mostrar']);
    expect(vocab.level('es', 'casa')).toBe(1);
    expect(vocab.level('es', 'mostrar')).toBe(1);
    const merge = changes.find((change) => change.merged && change.merged.length > 0)!;
    expect(merge.merged).toEqual([
      // An undo gives each its own level back, with its date; mostrar's own level had none.
      { word: 'casa', level: 1, before: [{ word: 'casa', level: 1, changed: 2000 }, { word: 'casas', level: 2, changed: 1000 }], forms: ['casas'], kept: 'set' },
      { word: 'mostrar', level: 1, before: [{ word: 'mostrar', level: 2 }, { word: 'mostraba', level: 1, changed: 500 }], forms: ['mostraba'], kept: 'set' },
    ]);
  });

  it('follow the reader\'s order of levels, not the level ids', async () => {
    await putWords([
      { language: 'es', word: 'casa', level: 3 },
      { language: 'es', word: 'casas', level: 1 },
    ]);
    // An order in which level 3 comes before level 1.
    const order: Level[] = [0, 3, 1, 2];
    const { vocab } = setUp({ es: { casas: 'casa' } }, (level) => order.indexOf(level));
    await vocab.load('es');
    await vocab.matchForms('es', ['casa']);
    expect(vocab.level('es', 'casa')).toBe(1);
  });

  it('are not lost when the move cannot be written: the stored rows still give the same levels', async () => {
    await putWords([
      { language: 'es', word: 'casa', level: 1 },
      { language: 'es', word: 'casas', level: 2 },
    ]);
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const refused = vi.spyOn(db, 'writeWords').mockRejectedValue(new DOMException('The quota has been exceeded.', 'QuotaExceededError'));
    const first = setUp({ es: { casas: 'casa' } });
    await first.vocab.load('es');
    await first.vocab.matchForms('es', ['casa']);
    expect(first.vocab.level('es', 'casas')).toBe(2);
    // Nothing was written: neither the put nor the delete alone.
    expect(await storedRows('es')).toEqual({ casa: 1, casas: 2 });
    refused.mockRestore();
    const second = setUp({ es: { casas: 'casa' } });
    await second.vocab.load('es');
    await second.vocab.matchForms('es', ['casa']);
    expect(second.vocab.level('es', 'casa')).toBe(2);
    expect(second.vocab.level('es', 'casas')).toBe(2);
    expect(await storedRows('es')).toEqual({ casa: 2 });
  });

  it('are moved when imported from a file made before the change', async () => {
    const { vocab } = setUp({ es: { casas: 'casa' } });
    await vocab.load('es');
    await vocab.importRows([
      { language: 'es', word: 'casas', level: 2 },
      { language: 'es', word: 'casa', level: 1 },
    ]);
    expect(vocab.apart('es')).toEqual([{ word: 'casa', forms: ['casas'] }]);
    await vocab.matchForms('es', ['casa']);
    expect(vocab.saved('es')).toEqual([{ word: 'casa', level: 2 }]);
  });
});

describe('the popup\'s dictionary forms', () => {
  it('offers the one the level follows first, then the other form-of lines', () => {
    const dragen = {
      word: 'dragen',
      phonetic: '',
      definitions: [
        { partOfSpeech: 'Noun', text: 'definite singular of drage', formOf: true as const, lemma: 'drage' },
        { partOfSpeech: 'Verb', text: 'past participle of dra', formOf: true as const, lemma: 'dra' },
        { partOfSpeech: 'Verb', text: 'past participle of dra (another sense)', formOf: true as const, lemma: 'dra' },
      ],
      lemma: 'drage',
    };
    expect(entryForms('nb', 'dragen', dragen)).toEqual(['drage', 'dra']);
    const era = {
      word: 'era',
      phonetic: '',
      definitions: [
        { partOfSpeech: 'Noun', text: 'era, age' },
        { partOfSpeech: 'Verb', text: 'first/third-person singular imperfect indicative of ser', formOf: true as const, lemma: 'ser' },
      ],
    };
    expect(entryForms('es', 'era', era)).toEqual(['era', 'ser']);
    // An entry cached before the lines kept their word offers its one form.
    expect(entryForms('es', 'casas', { word: 'casas', phonetic: '', definitions: [{ partOfSpeech: 'Noun', text: 'plural of casa', formOf: true }], lemma: 'casa' })).toEqual(['casa']);
  });
});

describe('practice records', () => {
  it('go with a level that moved to the dictionary form, unless it has its own', async () => {
    saveRecord('es', 'casas', { box: 3, due: 1 });
    saveRecord('es', 'podo', { box: 1, due: 2 });
    saveRecord('es', 'poder', { box: 4, due: 3 });
    await moveRecords('es', [
      { from: 'casas', to: 'casa' },
      { from: 'podo', to: 'poder' },
    ]);
    expect(records('es')).toEqual({ casa: { box: 3, due: 1 }, poder: { box: 4, due: 3 } });
  });
});

describe('imported forms kept apart at different levels (R21 design A)', () => {
  it('show their own levels until the reader sets one on any of them, which gives them all that level', async () => {
    const { vocab } = setUp({ es: { vivía: 'vivir', vivían: 'vivir', vive: 'vivir' } });
    await vocab.load('es');
    await vocab.importRows([
      { language: 'es', word: 'vivía', level: 1 },
      { language: 'es', word: 'vivían', level: 2 },
    ]);
    expect(vocab.level('es', 'vivía')).toBe(1);
    expect(vocab.level('es', 'vivían')).toBe(2);
    // A form with no level of its own shows its dictionary form's, as before.
    expect(vocab.level('es', 'vive')).toBe(0);
    expect(vocab.apart('es')).toEqual([{ word: 'vivir', forms: ['vivía', 'vivían'] }]);
    await vocab.set('es', [{ word: 'vivían', level: 3 }]);
    expect(vocab.apart('es')).toEqual([]);
    expect(vocab.level('es', 'vivía')).toBe(3);
    expect(await storedRows('es')).toEqual({ vivir: 3 });
  });

  it('match to the level set last', async () => {
    const { vocab } = setUp({ es: { casas: 'casa' } });
    await vocab.load('es');
    await vocab.importRows([
      { language: 'es', word: 'casa', level: 2, changed: 1000 },
      { language: 'es', word: 'casas', level: 1, changed: 3000 },
    ]);
    expect(vocab.apart('es')).toEqual([{ word: 'casa', forms: ['casas'] }]);
    await vocab.matchForms('es', ['casa']);
    expect(vocab.level('es', 'casa')).toBe(1);
    expect(vocab.changedAt('es', 'casa')).toBe(3000);
  });
});

describe('forms that HiLight finds to be one word', () => {
  it('join at loading to the level set last', async () => {
    await putWords([
      { language: 'es', word: 'casa', level: 2, changed: 1000 },
      { language: 'es', word: 'casas', level: 1, changed: 3000 },
    ]);
    const { vocab } = setUp({ es: { casas: 'casa' } });
    await vocab.load('es');
    expect(vocab.apart('es')).toEqual([]);
    expect(await storedRows('es')).toEqual({ casa: 1 });
    expect(vocab.changedAt('es', 'casa')).toBe(3000);
  });

  it('stay apart where the reader left them as they are', async () => {
    await putWords([
      { language: 'es', word: 'casa', level: 2 },
      { language: 'es', word: 'casas', level: 1 },
    ]);
    const { vocab } = setUp({ es: { casas: 'casa' } }, undefined, () => new Set(['casa']));
    await vocab.load('es');
    expect(vocab.apart('es')).toEqual([{ word: 'casa', forms: ['casas'] }]);
    expect(vocab.level('es', 'casas')).toBe(1);
    expect(await storedRows('es')).toEqual({ casa: 2, casas: 1 });
  });
});

describe('the copy kept before levels move', () => {
  it('holds the rows as first read, and is not overwritten by a later load', async () => {
    await putWords([
      { language: 'es', word: 'casas', level: 1 },
      { language: 'es', word: 'casa', level: 2 },
    ]);
    const first = setUp({ es: { casas: 'casa' } });
    await first.vocab.load('es');
    await first.vocab.matchForms('es', ['casa']);
    const kept = JSON.parse(localStorage.getItem('hilight-words-before-forms:es')!);
    expect(Object.fromEntries(kept.words)).toEqual({ casas: 1, casa: 2 });
    expect(await storedRows('es')).toEqual({ casa: 2 });
    // A second session reads the moved rows; the copy still shows the earlier ones.
    const second = setUp({ es: { casas: 'casa' } });
    await second.vocab.load('es');
    expect(Object.fromEntries(JSON.parse(localStorage.getItem('hilight-words-before-forms:es')!).words)).toEqual({ casas: 1, casa: 2 });
  });

  it('is not kept for a Vocabulary of many thousand words, so that localStorage never grows with the words', async () => {
    localStorage.removeItem('hilight-words-before-forms:es');
    const many = Array.from({ length: Math.ceil(LONGEST_BEFORE_FORMS_COPY / 10) }, (_, i) => ({ language: 'es', word: `palabra${i}`, level: 1 as const }));
    await putWords([...many, { language: 'es', word: 'casas', level: 1 }]);
    const { vocab } = setUp({ es: { casas: 'casa' } });
    await vocab.load('es');
    expect(localStorage.getItem('hilight-words-before-forms:es')).toBeNull();
    expect((await storedRows('es')).casa).toBe(1);
  });

  it('is not kept when it would crowd the settings out of localStorage', async () => {
    localStorage.removeItem('hilight-words-before-forms:es');
    localStorage.setItem('hilight-test-filler', 'x'.repeat(MOST_STORED_WITH_BEFORE_FORMS - 20));
    try {
      await putWords([{ language: 'es', word: 'casas', level: 1 }]);
      const { vocab } = setUp({ es: { casas: 'casa' } });
      await vocab.load('es');
      expect(localStorage.getItem('hilight-words-before-forms:es')).toBeNull();
      expect(await storedRows('es')).toEqual({ casa: 1 });
    } finally {
      localStorage.removeItem('hilight-test-filler');
    }
  });
});
