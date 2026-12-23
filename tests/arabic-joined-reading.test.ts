import { describe, expect, it } from 'vitest';
import { arabicJoinedReading } from '../src/dictionary/fallback-forms';
import type { DictionaryEntry } from '../src/types';

const entry = (word: string, ...kinds: [string, boolean?][]): DictionaryEntry => ({
  word,
  phonetic: '',
  definitions: kinds.map(([partOfSpeech, formOf = false]) => ({ partOfSpeech, text: 'x', ...(formOf && { formOf: true as const }) })),
});

// Hand check of modern Arabic pages (18 Dec 2026): an unvowelled word whose own page is only a form of a verb.
describe('an Arabic word read as a shorter word with something written onto it', () => {
  it('takes a preposition or the article off before a noun, an adjective or a particle', () => {
    expect(arabicJoinedReading('لحسن', 'حسن', entry('حسن', ['Adjective'], ['Noun']))).toBe(true);
    expect(arabicJoinedReading('الحظ', 'حظ', entry('حظ', ['Noun']))).toBe(true);
    expect(arabicJoinedReading('بأنه', 'أنه', entry('أنه', ['Particle']))).toBe(true);
    expect(arabicJoinedReading('لحياة', 'حياة', entry('حياة', ['Noun']))).toBe(true);
    expect(arabicJoinedReading('بأنهم', 'أن', entry('أن', ['Conjunction']))).toBe(true);
    // The article makes a pronoun a noun: الأنا, "the ego".
    expect(arabicJoinedReading('الأنا', 'أنا', entry('أنا', ['Pronoun']))).toBe(true);
  });

  it('never before a verb, a pronoun or a name: كانت is "she was"', () => {
    expect(arabicJoinedReading('كانت', 'انت', entry('انت', ['Pronoun']))).toBe(false);
    expect(arabicJoinedReading('كسرت', 'سرت', entry('سرت', ['Verb', true]))).toBe(false);
    expect(arabicJoinedReading('كتبت', 'تبت', entry('تبت', ['Proper noun']))).toBe(false);
  });

  it('never takes a conjunction off: فتحت is "she opened", not "and under"', () => {
    expect(arabicJoinedReading('فتحت', 'تحت', entry('تحت', ['Preposition']))).toBe(false);
  });

  it('takes a pronoun off the end only to leave a pronoun or a particle', () => {
    expect(arabicJoinedReading('أناك', 'أنا', entry('أنا', ['Pronoun']))).toBe(true);
    expect(arabicJoinedReading('كتبنا', 'كتب', entry('كتب', ['Noun'], ['Verb']))).toBe(false);
  });

  it('takes the ending -an off a noun, an adjective or an adverb: دورا is "a role", not "they two turned"', () => {
    expect(arabicJoinedReading('دورا', 'دور', entry('دور', ['Noun'], ['Verb']))).toBe(true);
    expect(arabicJoinedReading('وفقا', 'وفق', entry('وفق', ['Preposition']))).toBe(true);
    expect(arabicJoinedReading('قالا', 'قال', entry('قال', ['Verb']))).toBe(false);
  });
});
