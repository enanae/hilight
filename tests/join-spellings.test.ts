// Words that HiLight 2.3 and 2.4 saved twice from a word's page in Vocabulary (German Schwester beside schwester) are
// joined once, and nothing kept with either of them is lost, also when HiLight is closed in the middle.
import { IDBFactory } from 'fake-indexeddb';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Level, StoredLevel } from '../src/types';

type Row = { word: string; level: Level; changed?: number };

/** A device that has these words saved; the modules are read afresh, as when HiLight is opened. */
async function open(language: string) {
  vi.resetModules();
  const [db, vocab, notes, phrases, practice, lists, picks, shown, changes, state, registry, join] = await Promise.all([
    import('../src/vocab/db'),
    import('../src/vocab/vocabulary'),
    import('../src/notes/notes'),
    import('../src/phrases/store'),
    import('../src/practice/store'),
    import('../src/vocab/word-lists'),
    import('../src/app/sense-picks'),
    import('../src/vocab/shown-forms'),
    import('../src/vocab/changes'),
    import('../src/app/state'),
    import('../src/forms/registry'),
    import('../src/app/join-words'),
  ]);
  registry.settleFormTable(language);
  await practice.loadPractice();
  const putWords = (rows: readonly Row[]) => db.putWords(rows.map((row) => ({ language, ...row, level: row.level as StoredLevel })));
  /** All that is kept, as stored. */
  const kept = async () => {
    await Promise.all([vocab.vocabulary.load(language), notes.notes.load(language), phrases.phraseStore.load(language), practice.practiceStored()]);
    return {
      words: Object.fromEntries((await db.getWords(language)).map(({ word, level, changed }: Row) => [word, [level, changed]]).sort()),
      notes: Object.fromEntries(notes.notes.list(language).map(({ word, text }) => [word, text]).sort()),
      phrases: Object.fromEntries(phrases.phraseStore.list(language).map(({ id, level, note }) => [id, [level, note]]).sort()),
      practice: { ...practice.records(language) },
      lists: lists.wordLists(language).map(({ name, items }) => [name, items]),
      picks: JSON.parse(localStorage.getItem(picks.SENSE_PICKS_KEY) ?? '{}') as Record<string, string>,
    };
  };
  return { db, ...vocab, ...notes, ...phrases, ...practice, ...lists, ...picks, ...shown, ...changes, ...state, ...join, putWords, kept };
}

/** The German words of a reader who chose levels on words' pages, with all that can be kept beside a word. */
async function readerWithDoubles() {
  const device = await open('de');
  await device.putWords([
    { word: 'schwester', level: 1, changed: 1000 },
    { word: 'Schwester', level: 3, changed: 2000 },
    { word: 'büffel', level: 2, changed: 4000 },
    { word: 'Büffel', level: 1, changed: 3000 },
    { word: 'Bruder', level: 2, changed: 500 },
    { word: 'laufen', level: 4 },
  ]);
  await device.notes.importRows([{ language: 'de', word: 'laufen', text: 'to run' }]);
  await device.notes.restore('de', [
    ['schwester', { language: 'de', word: 'schwester', text: 'my sister', updated: '2026-12-10T00:00:00.000Z' }],
    ['Schwester', { language: 'de', word: 'Schwester', text: 'also a nurse', updated: '2026-12-11T00:00:00.000Z' }],
  ]);
  device.saveRecord('de', 'schwester', { box: 1, due: 10, answers: 'mr' });
  device.saveRecord('de', 'Schwester', { box: 3, due: 90, answers: 'rr' });
  device.saveRecord('de', 'Bruder', { box: 2, due: 20, answers: 'r' });
  device.createList('de', 'Family', ['Schwester', 'Bruder', 'phrase\nmeine Schwester'], 1);
  device.createList('de', 'Both', ['schwester', 'Schwester', 'laufen'], 2);
  device.pickSense('de', 'schwester', 'sister');
  device.pickSense('de', 'Schwester', 'nurse');
  device.pickSense('de', 'Bruder', 'brother');
  device.pickSense('es', 'Rosa', 'a name');
  await device.phraseStore.put({ language: 'de', id: 'meine Schwester', text: 'meine Schwester', words: ['meine', 'Schwester'], translation: null, sentence: null, book: null, level: 2, saved: '2026-12-10T00:00:00.000Z', note: 'said of a nun too' });
  await device.practiceStored();
  return device;
}

const JOINED = {
  words: { bruder: [2, 500], 'büffel': [2, 4000], laufen: [4, undefined], schwester: [3, 2000] },
  notes: { laufen: 'to run', schwester: 'my sister\nalso a nurse' },
  lists: [['Family', ['schwester', 'bruder', 'phrase\nmeine schwester']], ['Both', ['schwester', 'laufen']]],
  picks: { 'de\u0000schwester': 'nurse', 'de\u0000bruder': 'brother', 'es\u0000Rosa': 'a name' },
};

beforeEach(() => {
  indexedDB = new IDBFactory();
  localStorage.clear();
});
afterEach(() => vi.restoreAllMocks());

describe('words saved in two spellings', () => {
  it('are joined with all that is kept beside them, and an undo puts everything back', async () => {
    const device = await readerWithDoubles();
    const before = await device.kept();
    expect(await device.joinSameWords('de')).toBe(2);
    const after = await device.kept();
    expect(after).toMatchObject(JOINED);
    // The schedule is that of the level kept, the answers are both spellings'.
    expect(after.practice).toEqual({ schwester: expect.objectContaining({ box: 3, due: 90, answers: 'mrrr' }), bruder: expect.objectContaining({ box: 2, due: 20, answers: 'r' }) });
    expect(after.phrases).toEqual({ 'meine schwester': [2, 'said of a nun too'] });
    expect(device.shownForm('de', 'schwester')).toBe('Schwester');
    expect(device.updateChanges.value.at(-1)?.message).toBe('Joined 2 words that were saved twice, with and without a capital letter (“Büffel”, “Schwester”)');
    // The levels replaced are under Recent changes.
    const [change] = await device.listChanges();
    expect(change?.cause).toEqual({ kind: 'spellings', kept: 'set' });
    expect(change?.words).toEqual([{ word: 'büffel', before: 1, changed: 3000, after: 2 }, { word: 'schwester', before: 1, changed: 1000, after: 3 }]);

    await device.updateChanges.value.at(-1)!.undo!();
    expect(await device.kept()).toEqual(before);
    expect(await device.listChanges()).toEqual([]);
  });

  it('are joined once: opened again, nothing changes', async () => {
    const device = await readerWithDoubles();
    await device.joinSameWords('de');
    const after = await device.kept();
    const again = await open('de');
    expect(await again.joinSameWords('de')).toBe(0);
    expect(await again.kept()).toEqual(after);
    // Also where the version was never noted.
    localStorage.removeItem(again.WORDS_JOINED_KEY);
    expect(await again.joinSameWords('de')).toBe(0);
    expect(await again.kept()).toEqual(after);
  });

  it.each(['notes are put', 'old notes go', 'phrases are put', 'old phrases go', 'levels are set'])('are joined at the next opening when HiLight was closed before %s', async (step) => {
    const whole = await readerWithDoubles();
    await whole.joinSameWords('de');
    const expected = await whole.kept();

    indexedDB = new IDBFactory();
    localStorage.clear();
    const device = await readerWithDoubles();
    const closed = () => Promise.reject(new Error('closed'));
    if (step === 'notes are put') vi.spyOn(device.notes, 'restore').mockImplementation(closed);
    if (step === 'phrases are put') vi.spyOn(device.phraseStore, 'restore').mockImplementation(closed);
    if (step === 'levels are set') vi.spyOn(device.vocabulary, 'set').mockImplementation(closed);
    for (const [at, store] of [['old notes go', device.notes], ['old phrases go', device.phraseStore]] as const) {
      if (step !== at) continue;
      const restore = store.restore as (language: string, rows: [string, null][]) => Promise<void>;
      vi.spyOn(store, 'restore').mockImplementation((language: string, rows: unknown) => ((rows as [string, null][]).every(([, row]) => row === null) ? closed() : restore(language, rows as [string, null][])));
    }
    await expect(device.joinSameWords('de')).rejects.toThrow('closed');
    vi.restoreAllMocks();
    await device.practiceStored();

    const next = await open('de');
    expect(next.joinedVersion('de')).toBe(0);
    await next.joinSameWords('de');
    expect(await next.kept()).toEqual(expected);
    expect(next.joinedVersion('de')).toBe(4);
  });

  it('are not noted as joined when the device refused to store them', async () => {
    const device = await readerWithDoubles();
    vi.spyOn(console, 'error').mockImplementation(() => {});
    vi.spyOn(IDBObjectStore.prototype, 'put').mockImplementation(function (this: IDBObjectStore) {
      throw new DOMException('full', 'QuotaExceededError');
    });
    await device.joinSameWords('de').catch(() => {});
    vi.restoreAllMocks();
    expect(device.joinedVersion('de')).toBe(0);
  });

  it('leave a phrase where only another way it is said has the other spelling', async () => {
    const device = await open('de');
    const phrase = { language: 'de', id: 'zu hause', text: 'zu Hause', words: ['zu', 'hause'], translation: null, sentence: null, book: null, level: 2 as Level, saved: '2026-12-10T00:00:00.000Z', notSame: ['Haus'] };
    await device.phraseStore.put(phrase);
    expect(await device.joinSameWords('de')).toBe(0);
    expect(device.phraseStore.get('de', 'zu hause')).toEqual({ ...phrase, notSame: ['haus'] });
  });

  it('leave a name with its capital, a Turkish I and İ, and an accent as they are', async () => {
    for (const [language, words] of [['es', ['rosa', 'Rosa', 'sí', 'si']], ['tr', ['ılık', 'ilik', 'Isı', 'ısı', 'İzmir', 'izmir']]] as const) {
      const device = await open(language);
      await device.putWords(words.map((word, i) => ({ word, level: 1 as Level, changed: i + 1 })));
      const before = await device.kept();
      expect(await device.joinSameWords(language)).toBe(0);
      expect(await device.kept()).toEqual(before);
    }
  });

  it('come from an older backup under one spelling', async () => {
    const device = await open('de');
    device.mergeWordLists({ de: [{ id: 'l1', name: 'Family', items: ['Schwester', 'schwester', 'phrase\nmeine Schwester'], at: 1 }] });
    device.mergeSensePicks({ 'de\u0000Schwester': 'nurse' });
    expect(device.wordLists('de')[0]!.items).toEqual(['schwester', 'phrase\nmeine schwester']);
    expect(device.pickedSense('de', 'schwester')).toBe('nurse');
  });
});
