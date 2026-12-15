// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { classInSentence } from '../src/app/class-in-sentence';
import { classFromWordBefore, usualClass } from '../src/text/degree-words';
import { fittingSense, type SenseLine } from '../src/app/sense-fit';

describe('a word read by the class it nearly always has, where no translation chooses (round 18)', () => {
  it('counts English words used nearly always as one class', () => {
    expect(usualClass('dress', 'en')).toBe('noun');
    expect(usualClass('playing', 'en')).toBe('verb');
    expect(usualClass('little', 'en')).toBe('adjective');
    expect(usualClass('work', 'en')).toBeUndefined(); // as often a verb as a noun
  });

  it('gives an English word its usual class when the word before says nothing', () => {
    expect(classInSentence('This ', 'en', 'dress')).toBe('noun');
    expect(classInSentence('when my brother is busy ', 'en', 'playing')).toBe('verb');
    // The word before still comes first: after "to" a verb.
    expect(classInSentence('I want to ', 'en', 'dress')).toBe('verb');
  });

  it('leaves the end of a joined word, and a verb after a preposition, to the dictionary', () => {
    expect(classInSentence('adult learners reach native-', 'en', 'like')).toBeUndefined();
    expect(classInSentence('native-like levels of ', 'en', 'use')).toBeUndefined();
  });

  it('does not make an adjective a noun after an article (the biggest hair)', () => {
    expect(classFromWordBefore('Cathy has the ', 'en', false, 'biggest')).toBeUndefined();
    expect(classFromWordBefore('Cathy has the ', 'en', false, 'hair')).toBe('noun');
  });

  it('leaves a book read with a translation to the translation', () => {
    expect(classInSentence('', 'es', 'vestido')).toBeUndefined();
  });

  it('then picks the first sense of that class', () => {
    const senses: SenseLine[] = [
      { text: 'To prepare (oneself); to make ready.', partOfSpeech: 'Verb' } as SenseLine,
      { text: 'An item of clothing worn by women.', partOfSpeech: 'Noun' } as SenseLine,
    ];
    expect(fittingSense(senses, null, classInSentence('This ', 'en', 'dress'))).toBe(1);
  });
});
