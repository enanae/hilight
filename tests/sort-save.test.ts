// A sort saves each word under the key the page reads it by: a form with a dictionary form gives its level to that form.
import { IDBFactory } from 'fake-indexeddb';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { closeDatabases } from '../src/vocab/db';
import { UNKNOWN } from '../src/types';

vi.mock('../src/vocab/vocabulary', async (actual) => {
  const real = await actual<typeof import('../src/vocab/vocabulary')>();
  const { createFormStore } = await import('../src/phrases/forms');
  const forms = createFormStore({ read: async () => new Map([['niños', 'niño']]), write: async () => {} });
  return { ...real, vocabulary: real.createVocabulary({ forms }) };
});

const { cardHeading, restoreWords, saveAnswersFromLastVisit, saveOutcomes, sort, sortBeforeReading } = await import('../src/app/sort');
const { unmarkedLine } = await import('../src/app/components/sort/NextPage');
const { vocabulary } = await import('../src/vocab/vocabulary');
const { modal } = await import('../src/app/state');
const { answer, startSort } = await import('../src/pile/pile');

beforeEach(async () => {
  await closeDatabases();
  indexedDB = new IDBFactory();
  localStorage.clear();
});

describe('saving a sort', () => {
  it('gives a form’s level to its dictionary form, so the word shows it, and takes it back on undo', async () => {
    await vocabulary.load('es');
    await saveOutcomes('es', { niños: { level: 1 } });
    expect(vocabulary.level('es', 'niños')).toBe(1);
    expect(vocabulary.level('es', 'niño')).toBe(1);
    await restoreWords('es', { niños: { level: UNKNOWN, name: false, skip: false } }, ['niños']);
    expect(vocabulary.level('es', 'niños')).toBe(UNKNOWN);
  });
});

describe('a card’s heading', () => {
  it('is the dictionary form the level goes to, and nothing when the word is its own (Ane, 8 Dec: miró, mirar)', async () => {
    await vocabulary.load('es');
    expect(cardHeading('es', 'niños')).toBe('niño');
    expect(cardHeading('es', 'casa')).toBeUndefined();
  });
});

describe('the line under the next page', () => {
  const page = (...words: string[]) => [words.map((word) => ({ text: `${word} `, word }))];
  it('says how many were unknown before the round, counting a form by its dictionary form', async () => {
    await vocabulary.load('es');
    await vocabulary.set('es', [{ word: 'niño', level: 2 }]);
    const roundTook = (word: string) => vocabulary.levelWord('es', word) === 'niño';
    expect(unmarkedLine(page('niños', 'casa'), 'es', roundTook)).toBe('1 word in these lines is still unknown, down from 2 before this round. That is few enough to learn as you read.');
    expect(unmarkedLine(page('niños', 'casa'), 'es')).toBe('1 word in these lines is still unknown. That is few enough to learn as you read.');
    expect(unmarkedLine(page('niños'), 'es', roundTook)).toBe('Every word in these lines has a level now. 1 had none before this round.');
  });
});

describe('a sort HiLight was closed in the middle of', () => {
  const item = (word: string) => ({ word, met: 1, ahead: 0, looked: 0, sentence: null, stretches: [], readTo: null });
  const halfDone = () => answer(startSort('es', 'libro', 'before', [item('casa'), item('perro')]), 'know');

  beforeEach(() => {
    modal.value = null;
    sort.value = halfDone();
  });

  it('has its answers saved at the next start, and keeps the words not reached for Carry on', async () => {
    await saveAnswersFromLastVisit();
    await vi.waitFor(() => expect(vocabulary.level('es', 'casa')).toBe(2));
    expect(sort.value?.items.map(({ word }) => word)).toEqual(['perro']);
  });

  it('is left alone when the reader is already sorting again', async () => {
    modal.value = 'sort';
    await saveAnswersFromLastVisit();
    expect(sort.value?.items).toHaveLength(2);
  });

  it('has its answers saved when a round before reading takes its place', async () => {
    await vocabulary.load('es');
    sortBeforeReading();
    await vi.waitFor(() => expect(vocabulary.level('es', 'casa')).toBe(2));
    expect(sort.value).toBeNull();
  });
});

describe('a sort in another tab', () => {
  const item = (word: string) => ({ word, met: 1, ahead: 0, looked: 0, sentence: null, stretches: [], readTo: null });
  const words = () => sort.value?.items.map(({ word }) => word);
  const otherTabStores = (stored: string) => {
    localStorage.setItem('hilight-sort', stored);
    window.dispatchEvent(new StorageEvent('storage', { key: 'hilight-sort', newValue: stored }));
  };

  beforeEach(() => {
    modal.value = null;
    sort.value = startSort('es', 'libro', 'before', [item('casa')]);
  });

  it('is the one to carry on with here too, and is no longer offered once it is finished there', () => {
    otherTabStores(JSON.stringify(startSort('es', 'libro', 'before', [item('perro')])));
    expect(words()).toEqual(['perro']);
    otherTabStores('');
    expect(sort.value).toBeNull();
  });

  it('never takes the place of the sort on screen', () => {
    modal.value = 'sort';
    otherTabStores(JSON.stringify(startSort('es', 'libro', 'before', [item('perro')])));
    expect(words()).toEqual(['casa']);
  });
});
