// A Sort card looks up the word it is headed with: "ser" said "was", from era, the form the book uses most (28 Dec 2026).
import { expect, it, vi } from 'vitest';
import { cardLookup } from '../src/app/sort-lookup';

vi.mock('../src/vocab/vocabulary', () => ({ vocabulary: { levelWord: (_language: string, word: string) => (word === 'era' ? 'ser' : word) } }));

it('looks up the dictionary form the card names', () => {
  expect(cardLookup('es', { word: 'era', shown: 'ser' })).toEqual({ word: 'ser', print: {} });
  expect(cardLookup('es', { word: 'casa' })).toEqual({ word: 'casa', print: {} });
});

it('looks a name up as the book prints it, with its capital', () => {
  expect(cardLookup('nl', { word: 'afrika', shown: 'Afrika' })).toEqual({ word: 'afrika', print: { printed: 'Afrika', opening: false } });
});
