// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { sentenceWithout, wordFromTranslations } from '../src/dictionary/word-by-translation';

describe("a word's part of its sentence's translation (F1)", () => {
  it('is the words only the translation with the word has', () => {
    expect(wordFromTranslations('They swam in the pond.', 'They swam in the.')).toBe('pond');
    expect(wordFromTranslations('He sat by the pond side all day.', 'He sat all day.')).toBe('by the pond side');
  });

  it('counts a word the other translation has fewer times', () => {
    expect(wordFromTranslations('the cat and the dog', 'the cat and dog')).toBe('the');
  });

  it('is nothing when the translations went apart, or nothing differs', () => {
    expect(wordFromTranslations('One two three four five six', 'Seven')).toBeNull();
    expect(wordFromTranslations('Same words', 'same words')).toBeNull();
  });

  it('joins the text around the word', () => {
    expect(sentenceWithout('Nadaban en el ', ' grande.')).toBe('Nadaban en el grande.');
  });
});
