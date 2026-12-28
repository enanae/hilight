// @vitest-environment node
// A sort kept on the device is read back whole, also one an earlier version left half done: no answer is lost.
import { describe, expect, it } from 'vitest';
import { answer, startSort, type Before, type SortItem } from '../src/pile/pile';
import { storedSort } from '../src/pile/stored-sort';
import { KNOWN, UNKNOWN } from '../src/types';

const none: Before = { level: UNKNOWN, name: false, skip: false };
const item = (word: string): SortItem => ({ word, met: 3, ahead: 1, looked: 0, sentence: `Un ${word} aquí.`, moreSentences: [] });
const WORDS = ['ratón', 'diente', 'Pérez', 'cola'];
const started = () => startSort('es', 'libro', 'came-back', WORDS.map(item));
const throughStorage = (value: unknown): unknown => JSON.parse(JSON.stringify(value));

describe('a sort kept on the device', () => {
  it('is read back as it was', () => {
    const half = { ...answer(answer(started(), { level: KNOWN }, none), 'skip', none), cut: ['diente'] };
    expect(storedSort(throughStorage(half))).toEqual({ sort: half, unsaved: null });
  });

  it('is none when it is not well formed', () => {
    const nothing = { sort: null, unsaved: null };
    for (const wrong of ['x', null, 3, {}, { ...started(), source: 'nowhere' }, { ...started(), items: [] }, { ...started(), items: [{ met: 3 }] }]) expect(storedSort(wrong)).toEqual(nothing);
    expect(storedSort({ ...started(), at: 2 }).sort).toBeNull();
  });
});

describe('a sort an earlier version kept', () => {
  const earlier = (over: object) => throughStorage({ ...started(), card: 0, cards: [], saved: {}, ...over });
  const words = (value: unknown) => storedSort(value).sort?.items.map(({ word }) => word);

  it('in its first round: the answers are handed on to be saved, and the words without a level are carried on with', () => {
    const { sort, unsaved } = storedSort(earlier({ step: 'pass', at: 3, answers: ['know', 'unsure', 'skip'] }));
    expect(unsaved).toEqual({ language: 'es', outcomes: { ratón: { level: KNOWN }, Pérez: 'skip' } });
    expect(sort).toMatchObject({ step: 'pass', at: 0, answers: [] });
    expect(sort?.items.map(({ word }) => word)).toEqual(['diente', 'cola']);
  });

  it('at its review: a level chosen there is kept', () => {
    const { sort, unsaved } = storedSort(earlier({ step: 'check', at: 4, answers: ['know', 'know', 'name', 'know'], levels: { diente: 1 } }));
    expect(unsaved?.outcomes).toEqual({ ratón: { level: KNOWN }, diente: { level: 1 }, Pérez: 'name', cola: { level: KNOWN } });
    expect(sort).toBeNull();
  });

  it('in its second round, whose answers were saved: the words still to get a level', () => {
    const second = earlier({ step: 'cards', at: 4, answers: ['know', 'unsure', 'unsure', 'unsure'], card: 1, saved: { ratón: { level: KNOWN }, diente: { level: 1 } } });
    expect(storedSort(second).unsaved).toBeNull();
    expect(words(second)).toEqual(['Pérez', 'cola']);
  });

  it('at its end: nothing is left', () => {
    expect(storedSort(earlier({ step: 'end', at: 4, answers: ['know', 'know', 'know', 'know'] }))).toEqual({ sort: null, unsaved: null });
  });

  it('with the places of the line that stood on the card: its sentences are kept, and nothing else of it', () => {
    const items = started().items.map(({ moreSentences: _, ...rest }) => ({
      ...rest,
      stretches: [1, 0, 1],
      readTo: 0.5,
      at: 0.1,
      samples: [{ at: 0.1, sentence: rest.sentence }, { at: 0.9, sentence: 'Otra vez.' }],
    }));
    expect(storedSort(throughStorage({ ...started(), items })).sort?.items).toEqual(started().items.map((each) => ({ ...each, moreSentences: ['Otra vez.'] })));
  });

  it('from before 22 December 2026, which held every place a word is met in', () => {
    const items = started().items.map(({ moreSentences: _, ...rest }) => ({ ...rest, places: [0.1] }));
    expect(storedSort(earlier({ step: 'pass', at: 0, answers: [], items })).sort?.items).toEqual(started().items);
  });
});
