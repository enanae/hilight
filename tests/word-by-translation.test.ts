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
    // Words far apart are not one word's: the translations were worded differently.
    expect(wordFromTranslations('She has helped create financial chances for women who prostitute themselves', 'She has helped create economic chances for women who sell themselves')).toBeNull();
    expect(wordFromTranslations('Same words', 'same words')).toBeNull();
  });

  it('finds a word both translations have twice at the right place (smædekampagne, 23 Dec 2026)', () => {
    const whole = 'The critique is part of a smear campaign against the government, is a government-supporting attempt';
    const without = 'The critique is part of one against the government, is a government-supporting attempt';
    expect(wordFromTranslations(whole, without)).toBe('a smear campaign');
  });

  it('joins the text around the word', () => {
    expect(sentenceWithout('Nadaban en el ', ' grande.')).toBe('Nadaban en el grande.');
  });
});
