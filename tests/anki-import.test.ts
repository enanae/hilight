/** What an import from Anki does with the reader's words, and that Undo takes all of it back (src/app/anki-import). */
import 'fake-indexeddb/auto';
import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { getKeptCards } from '../src/anki/db';
import type { AnkiNote } from '../src/anki/read-package';
import { importPlan, stillAsAdded, takeBack } from '../src/app/anki-import/apply';
import type { CardGroup, LevelsFrom } from '../src/app/anki-import/file';
import { importsNothing, planImport, type ImportChoices } from '../src/app/anki-import/plan';
import { changeTitle } from '../src/app/components/copies/RecentChanges';
import { levels } from '../src/app/state';
import { DEFAULT_LEVELS } from '../src/levels/config';
import { notes } from '../src/notes/notes';
import { phraseStore } from '../src/phrases/store';
import { KNOWN, type Level } from '../src/types';
import { listChanges, undoChange } from '../src/vocab/changes';
import { vocabulary } from '../src/vocab/vocabulary';

const LEARNING = 1 as Level;
const FIELDS = ['Word', 'Reading', 'Definition', 'Sentence', 'Note', 'Book'];
const AS_IN_ANKI: ImportChoices = { levelForAll: null, notStudied: false };

const card = (word: string, days = 0, over: Partial<AnkiNote> = {}): AnkiNote => ({ guid: `other-${word}`, kind: 1, fields: [word, '', '', '', '', ''], days, studied: days > 0, deck: 'Spanish', tags: [], changed: 1000, ...over });
const ownWord = (word: string, days = 0, fields: Partial<Record<(typeof FIELDS)[number], string>> = {}) => card(word, days, { guid: `hilight-es-word-${word}`, fields: FIELDS.map((name) => fields[name] ?? (name === 'Word' ? word : '')) });
const ownPhrase = (id: string, fields: Record<string, string> = {}, days = 0) => ({ ...ownWord(id, days, fields), guid: `hilight-es-phrase-${id}` });
const group = (cards: AnkiNote[]): CardGroup[] => [{ deck: 'Spanish', kind: 1, notes: cards, fields: FIELDS, field: 0, share: 1 }];
const plan = (cards: AnkiNote[], choices: Partial<ImportChoices> = {}, levelsFrom: LevelsFrom = 'anki') => planImport('es', group(cards), levelsFrom, { ...AS_IN_ANKI, ...choices });
const levelsOf = (found: Awaited<ReturnType<typeof plan>>) => Object.fromEntries([...found.words].map(([word, { level }]) => [word, level]));

beforeAll(() => Promise.all([vocabulary.load('es'), phraseStore.load('es'), notes.load('es')]));

beforeEach(async () => {
  levels.value = DEFAULT_LEVELS;
  await vocabulary.set('es', vocabulary.saved('es').map(({ word }) => ({ word, level: 0 as Level })));
  await vocabulary.set('es', [{ word: 'gato', level: LEARNING }, { word: 'perro', level: KNOWN }]);
  await phraseStore.restore('es', phraseStore.list('es').map(({ id }) => [id, null]));
  await notes.restore('es', notes.list('es').map(({ word }) => [word, null]));
});

describe('the level of an imported word', () => {
  it('follows Anki: Known from 21 days, Learning below, and left out when never studied', async () => {
    const found = await plan([card('casa', 21), card('mesa', 20), card('silla')]);
    expect(levelsOf(found)).toEqual({ casa: KNOWN, mesa: LEARNING });
    expect(found.leftOut.notStudied).toEqual(['silla']);
    expect(levelsOf(await plan([card('silla')], { notStudied: true }))).toEqual({ silla: LEARNING });
  });

  it('is the one the reader gives all, with or without a history', async () => {
    expect(levelsOf(await plan([card('casa', 90)], { levelForAll: LEARNING }))).toEqual({ casa: LEARNING });
    expect(levelsOf(await plan([card('casa')], { levelForAll: KNOWN }, 'nothing'))).toEqual({ casa: KNOWN });
  });

  it('is that of the card known best, whatever the order', async () => {
    expect(levelsOf(await plan([card('casa', 2), card('la casa', 40), card('casa', 3)]))).toEqual({ casa: KNOWN });
  });

  it('is the reader’s own first level where Learning is gone', async () => {
    levels.value = [DEFAULT_LEVELS[0]!, { id: 3, name: 'New to me', color: 'blue', style: 'highlight' }, DEFAULT_LEVELS[2]!];
    expect(levelsOf(await plan([card('mesa', 5)]))).toEqual({ mesa: 3 });
  });

  it('is never Known for a word Anki still shows often, where the reader has only Unknown and Known', async () => {
    levels.value = [DEFAULT_LEVELS[0]!, DEFAULT_LEVELS[2]!];
    const found = await plan([card('mesa', 5), card('casa', 30)]);
    expect(levelsOf(found)).toEqual({ casa: KNOWN });
    expect(found.leftOut.notKnownYet).toEqual(['mesa']);
  });
});

describe('words marked in HiLight', () => {
  it('keep their level, and are counted once', async () => {
    const found = await plan([card('el gato', 90), card('gato', 90), card('perro', 1)]);
    expect(found.words.size).toBe(0);
    expect([...found.already.values()]).toEqual([{ shown: 'gato', level: LEARNING }, { shown: 'perro', level: KNOWN }]);
    await importPlan('es', found, false);
    expect(vocabulary.level('es', 'gato')).toBe(LEARNING);
  });

  it('become Known when the reader asks, if Anki counts them so, and Undo gives the level and its date back', async () => {
    const date = vocabulary.changedAt('es', 'gato');
    const found = await plan([card('gato', 21), card('perro', 1)]);
    expect([...found.knownInAnki.keys()]).toEqual(['gato']);
    expect([importsNothing(found, false), importsNothing(found, true)]).toEqual([true, false]);
    const undo = await importPlan('es', found, true);
    expect(vocabulary.level('es', 'gato')).toBe(KNOWN);
    await undo();
    expect([vocabulary.level('es', 'gato'), vocabulary.changedAt('es', 'gato')]).toEqual([LEARNING, date]);
  });
});

describe('the cards HiLight exported', () => {
  const cards = [
    ownWord('casa', 0, { Note: 'my &amp; note', Definition: 'house', Sentence: 'La <b>casa</b>.' }),
    ownPhrase('por supuesto', { Word: 'Por supuesto', Definition: 'of course', Sentence: '<b>Por supuesto</b> que sí.', Book: 'Uno', Note: 'polite' }, 30),
    ownWord('gato', 0, { Note: 'meow' }),
  ];

  it('bring back words, phrases and notes, whether studied in Anki or not', async () => {
    const found = await plan(cards);
    expect(levelsOf(found)).toEqual({ casa: LEARNING });
    await importPlan('es', found, false);
    expect(phraseStore.get('es', 'por supuesto')).toMatchObject({ text: 'Por supuesto', words: ['por', 'supuesto'], translation: 'of course', sentence: 'Por supuesto que sí.', book: 'Uno', note: 'polite', level: KNOWN });
    expect([notes.get('es', 'casa'), notes.get('es', 'gato')]).toEqual(['my & note', 'meow']);
  });

  it('get the level they were exported with, unless Anki counts them as known since', async () => {
    const found = await plan([{ ...ownWord('casa'), tags: ['HiLight-Known'] }, ownWord('mesa'), ownWord('silla', 30)], {}, 'hilight');
    expect(levelsOf(found)).toEqual({ casa: KNOWN, mesa: LEARNING, silla: KNOWN });
  });

  it('keep the note and the phrase that are here', async () => {
    await notes.set('es', 'gato', 'mine');
    await importPlan('es', await plan(cards), false);
    const again = await plan(cards);
    expect(notes.get('es', 'gato')).toBe('mine');
    expect(again.phrasesAlready).toEqual(['Por supuesto']);
    expect(importsNothing(again, false)).toBe(true);
  });

  const keptGuids = async () => (await getKeptCards('es')).map(({ guid }) => guid);

  it('have the text of new words kept, without HTML of its own, until the import is undone', async () => {
    const undo = await importPlan('es', await plan([ownWord('mesa', 0, { Definition: 'table<script>alert(1)</script><img src=x onerror=a>', Sentence: 'La <b>mesa</b> es <i>alta</i>.' }), ownWord('gato', 0, { Definition: 'from a stranger' })]), false);
    const kept = (await getKeptCards('es')).find(({ guid }) => guid === 'hilight-es-word-mesa');
    expect(kept).toMatchObject({ seen: null, fields: { definition: 'table', sentence: 'La <b>mesa</b> es alta.' } });
    expect(await keptGuids()).not.toContain('hilight-es-word-gato');
    await undo();
    expect(await keptGuids()).not.toContain('hilight-es-word-mesa');
  });

  it('are not taken for words when the name is no word', async () => {
    const found = await plan([card('x', 0, { guid: `hilight-es-word-${'x'.repeat(5000)}`, fields: ['', '', '', '', '', ''] })]);
    expect(found.words.size).toBe(0);
  });

  it('are left out in another language', async () => {
    const found = await planImport('es', group([{ ...ownWord('maison'), guid: 'hilight-fr-word-maison' }]), 'hilight', AS_IN_ANKI);
    expect([found.words.size, found.leftOut.otherLanguage]).toEqual([0, ['maison']]);
  });
});

describe('an import undone later, from Undo recent changes', () => {
  const importAll = async () => {
    await importPlan('es', await plan([card('casa', 30), ownWord('mesa', 0, { Note: 'four legs' }), ownPhrase('de repente', { Word: 'de repente' })]), false);
    return (await listChanges())[0]!;
  };

  it('tells the words that were new from those that are Known since', async () => {
    await vocabulary.set('es', [{ word: 'perro', level: LEARNING }]);
    const raised = await plan([card('casa', 30), card('perro', 30)]);
    await importPlan('es', raised, true);
    expect(changeTitle((await listChanges())[0]!)).toBe('1 word imported from Anki, and 1 word changed to Known');
  });

  it('names what came, and takes back words, phrases and notes', async () => {
    const change = await importAll();
    expect(changeTitle(change)).toBe('2 words and 1 phrase imported from Anki');
    if (change.cause.kind !== 'anki') throw new Error('another change');
    await takeBack('es', change.cause);
    await undoChange(change, vocabulary);
    expect([vocabulary.level('es', 'casa'), vocabulary.level('es', 'mesa'), phraseStore.get('es', 'de repente'), notes.get('es', 'mesa')]).toEqual([0, 0, undefined, null]);
  });

  it('leaves a phrase the reader wrote a note on', async () => {
    const change = await importAll();
    await phraseStore.put({ ...phraseStore.get('es', 'de repente')!, note: 'mine' });
    if (change.cause.kind !== 'anki') throw new Error('another change');
    await takeBack('es', change.cause);
    expect(phraseStore.get('es', 'de repente')).toMatchObject({ note: 'mine' });
  });

  it('leaves a phrase and a note the reader changed since', async () => {
    const change = await importAll();
    await phraseStore.put({ ...phraseStore.get('es', 'de repente')!, level: KNOWN });
    await notes.set('es', 'mesa', 'wood');
    if (change.cause.kind !== 'anki') throw new Error('another change');
    expect(await stillAsAdded('es', change.cause)).toEqual({ phrases: [], notes: [] });
  });

  it('is kept when only a phrase came', async () => {
    await importPlan('es', await plan([ownPhrase('a veces', { Word: 'a veces' })]), false);
    expect(changeTitle((await listChanges())[0]!)).toBe('1 phrase imported from Anki');
  });
});
