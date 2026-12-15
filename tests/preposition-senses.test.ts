// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { isPreposition, prepositionRange } from '../src/app/preposition-senses';

const på = [
  { text: 'on', partOfSpeech: 'Preposition' },
  { text: 'on, against, touching; hanging from or being attached to (a vertical surface)', partOfSpeech: 'Preposition' },
  { text: 'at (some abstract concepts)', partOfSpeech: 'Preposition' },
  { text: 'in (a language or dialect)', partOfSpeech: 'Preposition' },
];

describe('a preposition outside an expression', () => {
  it('shows its usual senses side by side, each by its head word', () => {
    expect(prepositionRange(på)).toBe('on, at, in');
  });

  it('keeps to the preposition senses when the word is also something else', () => {
    expect(prepositionRange([{ text: 'because', partOfSpeech: 'Conjunction' }, { text: 'for', partOfSpeech: 'Preposition' }, { text: 'too', partOfSpeech: 'Preposition' }])).toBe('for, too');
  });

  it('gives nothing for a single sense, which is no guess', () => {
    expect(prepositionRange([{ text: 'with', partOfSpeech: 'Preposition' }])).toBeNull();
  });

  it('knows a preposition from the counted list, else from the dictionary', () => {
    expect(isPreposition('nb', 'På', [])).toBe(true);
    expect(isPreposition('nb', 'hus', [{ text: 'house', partOfSpeech: 'Noun' }])).toBe(false);
    expect(isPreposition('x-none', 'zu', [{ text: 'to', partOfSpeech: 'Preposition' }])).toBe(true);
  });
});
