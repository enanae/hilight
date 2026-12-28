import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import type { DictionaryEntry } from '../src/types';

const noun = (word: string, text: string): DictionaryEntry => ({ word, phonetic: '', definitions: [{ partOfSpeech: 'Noun', text }] });

vi.mock('../src/dictionary/lookup', async (original) => ({ ...(await original<object>()), lookupWord: async (_language: string, word: string) => ({ ok: true, entry: noun(word, 'grandmother') }) }));
// A sentence whose translation never comes.
vi.mock('../src/translate/translator', async (original) => ({ ...(await original<object>()), translationSupport: async () => 'ready', translate: () => new Promise(() => {}), translateWord: () => new Promise(() => {}) }));
vi.mock('../src/vocab/stands-for', () => ({ standsFor: (key: string, word: string) => key === word || (key === 'abuela' && word === 'abuelo') }));

const { entryForCard } = await import('../src/app/entry-for-card');
const { loadWordPairs } = await import('../src/forms/word-pairs');
const { loadExpressions } = await import('../src/phrases/expressions');
const { loadWordTypes } = await import('../src/dictionary/word-types');

beforeEach(async () => {
  await Promise.all([loadWordPairs('es'), loadExpressions('es'), loadWordTypes('es')]);
  vi.useFakeTimers();
});
afterEach(() => void vi.useRealTimers());

it('gives the printed word’s own definition also when the sentence’s translation is late: "grandmother" for abuela, not "grandfather"', async () => {
  const asked = entryForCard(noun('abuelo', 'grandfather'), 'abuelo', 'Los plátanos de mi abuela.', 'es');
  await vi.advanceTimersByTimeAsync(2000);
  const { word, definitions } = await asked;
  expect([word, definitions.map(({ text }) => text)]).toEqual(['abuela', ['grandmother']]);
});
