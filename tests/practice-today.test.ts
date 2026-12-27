/** @vitest-environment jsdom */
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { roundLabel } from '../src/app/practice-round';
import { practiceToday, wordsAndPhrases } from '../src/app/practice-today';
import { language, levels } from '../src/app/state';
import { DEFAULT_LEVELS } from '../src/levels/config';
import { phraseStore } from '../src/phrases/store';
import { newADay } from '../src/practice/new-words';
import { DAY_MS } from '../src/practice/schedule';
import { practiceMovesLevels, practicePhrases } from '../src/practice/settings';
import { loadPractice, PHRASE_PRACTICE_KEY, saveRecord } from '../src/practice/store';
import { KNOWN } from '../src/types';
import { vocabulary } from '../src/vocab/vocabulary';

const NOW = new Date(2026, 11, 27, 12).getTime();
const today = () => practiceToday('es', NOW);

beforeEach(async () => {
  language.value = 'es';
  levels.value = DEFAULT_LEVELS;
  practicePhrases.value = 'mixed';
  practiceMovesLevels.value = true;
  newADay.value = 5;
  await loadPractice();
});

afterEach(async () => {
  await vocabulary.set('es', vocabulary.saved('es').map(({ word }) => ({ word, level: 0 })));
  for (const row of phraseStore.list('es')) await phraseStore.remove('es', row.id);
  localStorage.clear();
});

const practisedNow = (word: string) => saveRecord('es', word, { box: 1, due: NOW + DAY_MS, step: 1, level: 1 });

describe('done with Practice for today', () => {
  it('needs something practised today, and nothing left', async () => {
    await vocabulary.set('es', [{ word: 'casa', level: 1 }, { word: 'gato', level: 1 }]);
    saveRecord('es', 'casa', { box: 2, due: NOW + 2 * DAY_MS, step: 1, level: 1 });
    saveRecord('es', 'gato', { box: 2, due: NOW + 2 * DAY_MS, step: 1, level: 1 });
    expect(today()).toMatchObject({ words: 0, round: null, done: false });
    practisedNow('casa');
    expect(today()).toMatchObject({ words: 1, done: true });
    saveRecord('es', 'gato', { box: 2, due: NOW - 1, step: 1, level: 1 });
    expect(today()).toMatchObject({ words: 1, done: false });
  });

  it('starts again the next day', async () => {
    await vocabulary.set('es', [{ word: 'casa', level: 1 }]);
    practisedNow('casa');
    expect(practiceToday('es', NOW + DAY_MS)).toMatchObject({ words: 0, done: false });
  });

  it('is not said while a phrase waits', async () => {
    await vocabulary.set('es', [{ word: 'casa', level: 1 }]);
    practisedNow('casa');
    await phraseStore.put({ language: 'es', id: 'de vez', text: 'de vez', words: ['de', 'vez'], translation: 'x', sentence: null, book: null, level: 1, saved: '2026-11-01T00:00:00Z' });
    expect(today().done).toBe(false);
    saveRecord('es', 'de vez', { box: 1, due: NOW - 1, step: 1, level: 1 }, PHRASE_PRACTICE_KEY);
    expect(today().done).toBe(false);
    practicePhrases.value = 'off';
    expect(today().done).toBe(true);
  });

  it('is not said while a word that Practice made Known has come back', async () => {
    await vocabulary.set('es', [{ word: 'casa', level: 1 }, { word: 'gato', level: KNOWN }]);
    practisedNow('casa');
    saveRecord('es', 'gato', { box: 3, due: NOW - 1, step: 3, level: KNOWN });
    expect(today()).toMatchObject({ round: { words: ['gato'] }, done: false });
  });
});

it('names what was practised, by kind', () => {
  expect([wordsAndPhrases(1, 0), wordsAndPhrases(20, 2), wordsAndPhrases(0, 1), wordsAndPhrases(0, 0)]).toEqual(['1 word', '20 words and 2 phrases', '1 phrase', '0 words']);
});

it('offers the next round of a day as other words', () => {
  expect(roundLabel({ words: ['a', 'b'], due: 1, waiting: 9 }, true)).toBe('Review 2 other words');
  expect(roundLabel({ words: ['a'], due: 1, waiting: 1 }, true)).toBe('Review 1 other word');
});
