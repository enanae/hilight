/** @vitest-environment jsdom */
// "Practise 7 words" in Vocabulary and at a chapter's end: which words it takes, and what it says.
import { beforeEach, describe, expect, it } from 'vitest';
import { offerLabel, wordsNotPractisedToday, wordsToPractise } from '../src/app/practice-offer';
import { closeDialog, modal, openPracticeRound, openVocabulary, panel } from '../src/app/state';
import { phraseItem } from '../src/practice/items';
import { keepPaused, forgetPaused, type PausedRun } from '../src/practice/paused';
import { DAY_MS, type PracticeRecord } from '../src/practice/schedule';
import { practiceLoaded, prune, saveRecord } from '../src/practice/store';
import { vocabulary } from '../src/vocab/vocabulary';

const NOW = Date.parse('2026-12-27T12:00:00');
const kept = (word: string, record: PracticeRecord) => (saveRecord('es', word, record));
/** Right two days ago (box 1 waits a day), right yesterday and waiting three days, right today. */
const due: PracticeRecord = { box: 1, due: NOW - DAY_MS };
const later: PracticeRecord = { box: 2, due: NOW + 2 * DAY_MS };
const today: PracticeRecord = { box: 1, due: NOW + DAY_MS };

beforeEach(async () => {
  await vocabulary.load('es');
  practiceLoaded.value = true;
  prune('es', new Set());
  forgetPaused('es');
  for (const word of ['uno', 'dos', 'tres', 'cuatro']) await vocabulary.set('es', [{ word: word, level: 1 }]);
  await vocabulary.set('es', [{ word: 'casa', level: 2 }]);
});

describe('which words the button takes', () => {
  it('takes the due, then those never practised, then those due on a later day, and no Known word', () => {
    kept('dos', later);
    kept('tres', due);
    expect(wordsToPractise('es', ['uno', 'dos', 'tres', 'casa', 'nunca'], NOW).items).toEqual(['tres', 'uno', 'dos']);
  });

  it('takes at most 20', async () => {
    const many = Array.from({ length: 30 }, (_, i) => `palabra${String.fromCharCode(97 + i)}`);
    for (const word of many) await vocabulary.set('es', [{ word: word, level: 1 }]);
    expect(wordsToPractise('es', many, NOW).items).toHaveLength(20);
  });

  it('leaves out the words practised today at a chapter end only', () => {
    kept('uno', today);
    expect(wordsNotPractisedToday('es', ['uno', 'dos'], NOW).items).toEqual(['dos']);
    expect(wordsToPractise('es', ['uno', 'dos'], NOW).items).toEqual(['dos', 'uno']);
  });

  it('goes on with the rest of a round stopped halfway, while all of it is listed', () => {
    const run: PausedRun = { session: { queue: ['tres', 'cuatro', 'uno'], answered: ['uno', 'dos'], missed: ['uno'], log: [{}, {}] } as never, source: 'any', from: 'book', levels: [], firstSteps: [], before: null, at: NOW - 1000 };
    keepPaused('es', run);
    const offer = wordsToPractise('es', ['uno', 'dos', 'tres', 'cuatro'], NOW);
    expect(offer).toEqual({ items: ['tres', 'cuatro'], leftOver: true });
    expect(offerLabel(offer)).toBe('Practise the other 2 words');
    expect(wordsToPractise('es', ['uno', 'dos', 'tres'], NOW).leftOver).toBe(false);
  });
});

it('says how many come', () => {
  expect(offerLabel({ items: ['a'], leftOver: false })).toBe('Practise 1 word');
  expect(offerLabel({ items: [phraseItem('a'), phraseItem('b')], leftOver: false }, 'phrases')).toBe('Practise 2 phrases');
  expect(offerLabel({ items: ['a'], leftOver: true })).toBe('Practise the last word');
});

it('goes back to Vocabulary when Practice was opened there, and only then', () => {
  openVocabulary();
  openPracticeRound(['uno'], 'words');
  expect(panel.value).toBe(null);
  closeDialog();
  expect([modal.value, panel.value]).toEqual([null, 'vocab']);
  panel.value = null;
  openPracticeRound(['uno'], 'words');
  closeDialog();
  expect([modal.value, panel.value]).toEqual([null, null]);
  openVocabulary();
  openPracticeRound(['uno'], 'words');
  modal.value = 'help';
  closeDialog();
  expect(panel.value).toBe(null);
});
