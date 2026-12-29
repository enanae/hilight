// A new list of usual words (src/forms/usual/) leads some spellings to another word. What the reader had marked goes on
// showing its level (red team of 2.4.0, 23 Dec 2026): until then "أدت" followed آد, "to bend", the first in the table;
// the first Arabic list has it follow أدى, "to lead to", and a mark given by a tap was gone after the update.
import { IDBFactory } from 'fake-indexeddb';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { BulkMark, Sitting } from '../src/diary/sittings';
import { parseFormTable } from '../src/forms/table';
import { withUsualFirst } from '../src/forms/usual';
import { closeDatabases } from '../src/vocab/db';

const [WORD, BEFORE, NOW] = ['أدت', 'آد', 'أدى'];
const TABLE = parseFormTable(['#hilight-forms 1 lemma-edits', `${BEFORE} 0${WORD}`, `${NOW} 2ت`].join('\n') + '\n');
const LIST = new Map([[WORD, NOW]]);
const KEPT_SHOWN_KEY = 'hilight-levels-kept-shown';

const sitting = (bulk: BulkMark[], language = 'ar'): Sitting => ({ id: 's', language, book: 'b', title: 'كتاب', start: 1, end: 2, startSection: 0, endSection: 0, words: [], bulk });

interface Reader {
  saved: Record<string, 1 | 2>;
  met?: string[];
  markedTogether?: string[];
  lookedUp?: [string, string][];
  /** What the version before noted of the languages it had gone through. */
  noted?: string;
  /** Whether the new list could be read when the table came. */
  listRead?: boolean;
}

/** The new version opened by this reader of Arabic, with its table and its list of usual words in use. */
async function updated({ saved, met = [], markedTogether = [], lookedUp = [], noted = '2026-12-23T15:00:00.000Z', listRead = true }: Reader) {
  vi.resetModules();
  localStorage.setItem(KEPT_SHOWN_KEY, JSON.stringify({ ar: noted }));
  const [db, { recordEncounter }, diary, { setFormTable }, { vocabulary }, { keepShownLevels, mergeKeptShown }] = await Promise.all([
    import('../src/vocab/db'),
    import('../src/app/encounters'),
    import('../src/diary/sittings'),
    import('../src/forms/registry'),
    import('../src/vocab/vocabulary'),
    import('../src/app/keep-shown-levels'),
  ]);
  await db.putWords(Object.entries(saved).map(([word, level]) => ({ language: 'ar', word, level })));
  await db.putLemmas('ar', new Map(lookedUp));
  for (const word of met) recordEncounter('ar', word, { sentence: 'أدت الريح.', book: 'كتاب', at: 1 });
  vi.spyOn(diary, 'readSittings').mockReturnValue([sitting(markedTogether.length > 0 ? [{ at: 1, level: 2, words: markedTogether }] : [])]);
  setFormTable('ar', listRead ? withUsualFirst(TABLE, LIST) : TABLE);
  await (await import('../src/forms/word-pairs')).loadWordPairs('ar');
  await vocabulary.load('ar');
  const listArrives = () => setFormTable('ar', withUsualFirst(TABLE, LIST));
  return { level: (word: string) => vocabulary.level('ar', word), keep: () => keepShownLevels('ar'), mergeKeptShown, listArrives };
}

describe('after a change of the list of usual words', () => {
  beforeEach(async () => {
    vi.restoreAllMocks();
    await closeDatabases();
    indexedDB = new IDBFactory();
    localStorage.clear();
  });

  it('a word marked before keeps its level, once', async () => {
    const { level, keep } = await updated({ saved: { [BEFORE]: 1 }, met: [WORD] });
    expect(level(WORD)).toBe(0);
    expect(await keep()).toBe(1);
    expect(level(WORD)).toBe(1);
    expect(await keep()).toBe(0);
  });

  it('it keeps its own level, not that of the word it would follow now', async () => {
    const { level, keep } = await updated({ saved: { [BEFORE]: 2, [NOW]: 1 }, met: [WORD] });
    expect(level(WORD)).toBe(1);
    await keep();
    expect([level(WORD), level(NOW)]).toEqual([2, 1]);
  });

  it('so does a word marked with many others at once', async () => {
    const { level, keep } = await updated({ saved: { [BEFORE]: 2 }, markedTogether: [BEFORE] });
    expect(await keep()).toBe(1);
    expect(level(WORD)).toBe(2);
  });

  it('a word the reader never met follows its usual word', async () => {
    const { level, keep } = await updated({ saved: { [BEFORE]: 1, [NOW]: 2 } });
    expect(await keep()).toBe(0);
    expect(level(WORD)).toBe(2);
  });

  it('a word that followed a lookup then as now is left alone', async () => {
    const { level, keep } = await updated({ saved: { [BEFORE]: 1, [NOW]: 2 }, met: [WORD], lookedUp: [[WORD, NOW]] });
    expect(await keep()).toBe(0);
    expect(level(WORD)).toBe(2);
  });

  it('a list that could not be read at first is waited for', async () => {
    const { level, keep, listArrives } = await updated({ saved: { [BEFORE]: 1 }, met: [WORD], listRead: false });
    expect(await keep()).toBe(0);
    expect(level(WORD)).toBe(1);
    listArrives();
    expect(await keep()).toBe(1);
    expect(level(WORD)).toBe(1);
  });

  it('a backup from the version before is gone through again, one from this version is not', async () => {
    const { level, keep, mergeKeptShown } = await updated({ saved: { [BEFORE]: 1 }, met: [WORD], noted: '2026-12-25T15:00:00.000Z list 1' });
    mergeKeptShown({ ar: '2026-12-25T16:00:00.000Z list 1' });
    expect(await keep()).toBe(0);
    mergeKeptShown({ ar: '2026-12-24T15:00:00.000Z' });
    expect(await keep()).toBe(1);
    expect(level(WORD)).toBe(1);
  });
});

describe('after participles moved under their verbs', () => {
  it('"considerata" keeps the level given while it followed considerato', async () => {
    vi.resetModules();
    await closeDatabases();
    indexedDB = new IDBFactory();
    localStorage.setItem(KEPT_SHOWN_KEY, JSON.stringify({ it: '2026-12-23T15:00:00.000Z' }));
    const table = parseFormTable('#hilight-forms 1 lemma-edits\nconsiderare 9to|0\nconsiderato aa ae b|1\n');
    const [db, { recordEncounter }, { tableInUse, loadUsualForms }, { setFormTable }, { vocabulary }, { keepShownLevels }] = await Promise.all([
      import('../src/vocab/db'),
      import('../src/app/encounters'),
      import('../src/forms/usual'),
      import('../src/forms/registry'),
      import('../src/vocab/vocabulary'),
      import('../src/app/keep-shown-levels'),
    ]);
    await db.putWords([{ language: 'it', word: 'considerato', level: 1 }]);
    recordEncounter('it', 'considerata', { sentence: 'È considerata bella.', book: 'Libro', at: 1 });
    setFormTable('it', tableInUse(table, 'it', await loadUsualForms('it')));
    await (await import('../src/forms/word-pairs')).loadWordPairs('it');
    await vocabulary.load('it');
    expect(vocabulary.level('it', 'considerata')).toBe(0);
    expect(await keepShownLevels('it')).toBe(1);
    // One the reader never met follows the verb.
    expect([vocabulary.level('it', 'considerata'), vocabulary.level('it', 'considerate')]).toEqual([1, 0]);
  });
});

/** The levels these words show after the update, where `saved` were given with the language's list of that number, `markedTogether` with many others at once. */
async function shownAfterUpdate(language: string, list: number, table: string, saved: Record<string, 1 | 2>, words: string[], markedTogether: string[] = []) {
  vi.resetModules();
  await closeDatabases();
  indexedDB = new IDBFactory();
  localStorage.setItem(KEPT_SHOWN_KEY, JSON.stringify({ [language]: `2026-12-27T15:00:00.000Z list ${list}` }));
  const parsed = parseFormTable(`#hilight-forms 1 lemma-edits\n${table}\n`);
  const [db, diary, { tableInUse, loadUsualForms }, { loadWordPairs }, { setFormTable }, { vocabulary }, { keepShownLevels }] = await Promise.all([
    import('../src/vocab/db'),
    import('../src/diary/sittings'),
    import('../src/forms/usual'),
    import('../src/forms/word-pairs'),
    import('../src/forms/registry'),
    import('../src/vocab/vocabulary'),
    import('../src/app/keep-shown-levels'),
  ]);
  await db.putWords(Object.entries(saved).map(([word, level]) => ({ language, word, level })));
  vi.spyOn(diary, 'readSittings').mockReturnValue([sitting([{ at: 1, level: 2, words: markedTogether }], language)]);
  setFormTable(language, tableInUse(parsed, language, await loadUsualForms(language), await loadWordPairs(language)));
  await vocabulary.load(language);
  await keepShownLevels(language);
  return words.map((word) => vocabulary.level(language, word));
}

describe('after words were put under another that has the same level', () => {
  it('the level given to niña stays on niña and its plural, and niño keeps its own', async () => {
    expect(await shownAfterUpdate('es', 2, 'niña 4s\nniño 4s', { niña: 1, niño: 2 }, ['niña', 'niñas', 'niño', 'niños'])).toEqual([1, 1, 2, 2]);
  });

  it.each([
    ['sv', 2, 'skriva\nskriven 5et 5na', { skriven: 1, skriva: 2 }, ['skrivet', 'skrivna', 'skriva']],
    ['da', 3, 'planlagt 8e\nplanlægge', { planlagt: 1, planlægge: 2 }, ['planlagt', 'planlagte', 'planlægge']],
    ['nb', 2, 'skutt 5e\nskyte', { skutt: 1, skyte: 2 }, ['skutt', 'skutte', 'skyte']],
    ['fi', 1, 'varattu 7a\nvarata', { varattu: 1, varata: 2 }, ['varattu', 'varattua', 'varata']],
  ] as const)('%s: the level given to a participle stays on its forms, and the verb keeps its own', async (language, list, table, saved, words) => {
    expect(await shownAfterUpdate(language, list, table, saved, [...words])).toEqual([1, 1, 2]);
  });
});

describe('after a word got a level of its own', () => {
  it('Hauptfrau goes on showing the level of Hauptmann, which was marked with the rest of the chapter', async () => {
    expect(await shownAfterUpdate('de', 2, 'Hauptmann 0hauptfrau 0hauptmann', { hauptmann: 2 }, ['hauptmann', 'hauptfrau'], ['hauptmann'])).toEqual([2, 2]);
  });
});

describe('after an update that finds words by their endings otherwise', () => {
  it.each([
    ['"hatırlatıyor", which no table lists', 'hatırlatıyor', []],
    ['"hatırlatmıyormuşsunuz", which HiLight lists nowhere and the reader’s book has', 'hatırlatmıyormuşsunuz', ['hatırlatmıyormuşsunuz']],
  ])('%s, keeps the level hatırlamak was given with the rest of a chapter', async (_, word, inBook) => {
    vi.resetModules();
    await closeDatabases();
    indexedDB = new IDBFactory();
    localStorage.setItem(KEPT_SHOWN_KEY, JSON.stringify({ tr: '2026-12-27T15:00:00.000Z list 1' }));
    const table = parseFormTable('#hilight-forms 1 lemma-edits\nhatırlamak 7tmak\n');
    const [db, diary, { tableInUse, loadUsualForms }, { loadWordPairs }, { setFormTable }, { vocabulary }, { keepShownLevels }] = await Promise.all([
      import('../src/vocab/db'),
      import('../src/diary/sittings'),
      import('../src/forms/usual'),
      import('../src/forms/word-pairs'),
      import('../src/forms/registry'),
      import('../src/vocab/vocabulary'),
      import('../src/app/keep-shown-levels'),
    ]);
    await db.putWords([{ language: 'tr', word: 'hatırlamak', level: 2 }]);
    vi.spyOn(db, 'bookWordsOf').mockResolvedValue(new Map([['a', new Map(inBook.map((printed) => [printed, 1]))]]));
    vi.spyOn(diary, 'readSittings').mockReturnValue([sitting([{ at: 1, level: 2, words: ['hatırlamak'] }], 'tr')]);
    setFormTable('tr', tableInUse(table, 'tr', await loadUsualForms('tr'), await loadWordPairs('tr')));
    await vocabulary.load('tr');
    expect(vocabulary.level('tr', word)).toBe(0);
    await keepShownLevels('tr');
    expect(vocabulary.level('tr', word)).toBe(2);
  });
});
