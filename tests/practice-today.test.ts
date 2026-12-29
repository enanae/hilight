/** @vitest-environment jsdom */
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { practiseLabel, wordsAndPhrases } from '../src/app/practice-round';
import { afterToday, practiceToday } from '../src/app/practice-today';
import { language, levels } from '../src/app/state';
import { phraseItem } from '../src/practice/items';
import { DEFAULT_LEVELS } from '../src/levels/config';
import { phraseStore } from '../src/phrases/store';
import { newADay } from '../src/practice/new-words';
import { DAY_MS } from '../src/practice/schedule';
import { practiceMovesLevels, practicePhrases } from '../src/practice/settings';
import { loadPractice, PHRASE_PRACTICE_KEY, saveRecord } from '../src/practice/store';
import { KNOWN, type Level } from '../src/types';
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
    expect(today()).toMatchObject({ words: 0, round: [], done: false });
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

  describe('what comes after', () => {
    const saveNew = async (words: string[]) => {
      // Marked one after the other: the newest first is a rule of practiceRound.
      for (const word of words) await vocabulary.set('es', [{ word, level: 1 }]);
    };

    it('names the words that are offered the next morning, those missed today first', async () => {
      const waiting = Array.from({ length: 8 }, (_, i) => `a${i}`);
      await saveNew(['casa', 'gato', ...waiting]);
      practisedNow('casa');
      saveRecord('es', 'gato', { box: 0, due: NOW, missed: true, step: 0, level: 1, first: NOW });
      const { tomorrow } = afterToday('es', NOW);
      expect(tomorrow[0]).toBe('gato');
      expect(tomorrow).toHaveLength(6);
      for (const hour of [0, 9, 23]) expect(practiceToday('es', new Date(2026, 11, 28, hour).getTime()).round).toEqual(expect.arrayContaining(tomorrow));
    });

    it('gives five more past the new words of the day, and none that were practised today', async () => {
      await saveNew(['casa', 'a1', 'a2', 'a3', 'a4', 'a5', 'a6']);
      practisedNow('casa');
      const { more } = afterToday('es', NOW);
      expect(more).toHaveLength(5);
      expect(more).not.toContain('casa');
    });

    it('is nothing when no word is left', async () => {
      await saveNew(['casa']);
      saveRecord('es', 'casa', { box: 2, due: NOW + 3 * DAY_MS, step: 1, level: 1 });
      expect(afterToday('es', NOW)).toEqual({ tomorrow: [], more: [] });
    });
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

  it('counts the phrases among what Home offers, and shares the new ones of a day between words and phrases', async () => {
    for (const word of ['a1', 'a2', 'a3', 'a4', 'a5']) await vocabulary.set('es', [{ word, level: 1 }]);
    const savePhrase = (id: string, level: Level = 1) => phraseStore.put({ language: 'es', id, text: id, words: id.split(' '), translation: 'x', sentence: null, book: null, level, saved: '2026-11-01T00:00:00Z' });
    await savePhrase('de vez');
    await savePhrase('sin embargo', KNOWN);
    expect(today().round).toHaveLength(5);
    expect(today().round[1]).toBe(phraseItem('de vez'));
    practicePhrases.value = 'off';
    expect(today().round).toHaveLength(5);
    expect(today().round).not.toContain(phraseItem('de vez'));
  });

  it('offers new phrases the newest first, as new words', async () => {
    const saved = { old: '2026-11-01T00:00:00Z', new: '2026-11-03T00:00:00Z', middle: '2026-11-02T00:00:00Z' };
    for (const [id, at] of Object.entries(saved)) await phraseStore.put({ language: 'es', id, text: id, words: [id], translation: 'x', sentence: null, book: null, level: 1, saved: at });
    expect(today().round).toEqual(['new', 'middle', 'old'].map(phraseItem));
  });

  it('is not said while a word that Practice made Known has come back', async () => {
    await vocabulary.set('es', [{ word: 'casa', level: 1 }, { word: 'gato', level: KNOWN }]);
    practisedNow('casa');
    saveRecord('es', 'gato', { box: 3, due: NOW - 1, step: 3, level: KNOWN });
    expect(today()).toMatchObject({ round: ['gato'], done: false });
  });
});

it('names what was practised, by kind', () => {
  expect([wordsAndPhrases(1, 0), wordsAndPhrases(20, 2), wordsAndPhrases(0, 1), wordsAndPhrases(0, 0)]).toEqual(['1 word', '20 words and 2 phrases', '1 phrase', '0 words']);
});

it('names a round for how many words come, and the next round of a day as more', () => {
  const [casa, gato, phrase] = ['casa', 'gato', phraseItem('de vez')];
  expect(practiseLabel([casa, gato])).toBe('Practise 2 words');
  expect(practiseLabel([casa, phrase, gato])).toBe('Practise 2 words and 1 phrase');
  expect(practiseLabel([phrase])).toBe('Practise 1 phrase');
  expect(practiseLabel([casa], true)).toBe('Practise 1 more word');
  expect(practiseLabel([casa, phrase, gato], true)).toBe('Practise 2 more words and 1 more phrase');
});
