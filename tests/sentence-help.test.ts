import { describe, expect, it } from 'vitest';
import { fittingSense, grammarMeaning } from '../src/app/sense-fit';
import { entryFittingSentence, splitAtWord, wordFromSentence } from '../src/app/sentence-help';
import { koreanForms } from '../src/dictionary/korean-particles';
import type { DictionaryEntry } from '../src/types';

describe('the sense the sentence translation fits, on every screen', () => {
  const de = ['bright; clear; distinct', 'white; white-coloured', 'genitive case marker', 'nominalizer'];

  it('picks the grammar sense of 的 when taking it out of the sentence changes no word of the translation', () => {
    const whole = 'The hippo was there too, strolling and looking for some delicious wild grass to eat.';
    expect(fittingSense(de, { whole, without: whole, to: 'en' })).toBe(2);
  });

  it('counts only small words (of, the) as no change: "of" added still means a grammar job', () => {
    expect(fittingSense(de, { whole: 'the house of my father', without: 'the house my father', to: 'en' })).toBe(2);
  });

  it('picks no grammar sense when the word adds a telling word, or when there is no translation without the word', () => {
    expect(fittingSense(de, { whole: 'a very bright light', without: 'a very light', to: 'en' })).toBe(0);
    expect(fittingSense(de, { whole: 'some wild grass', without: null, to: 'en' })).toBe(-1);
  });

  it('reads the words the word adds before the whole sentence: 해 in "Go find the sun" is "sun", not "year"', () => {
    const hae = ['year', 'sun', 'harm'];
    expect(fittingSense(hae, { whole: 'Go find the sun. It was a good year.', without: 'Go find the. It was a good year.', to: 'en' })).toBe(1);
  });

  it('knows a grammar sense by its words', () => {
    expect(grammarMeaning('genitive case marker')).toBe(true);
    expect(grammarMeaning('possessive particle')).toBe(true);
    expect(grammarMeaning('used after a verb to show it is done')).toBe(true);
    expect(grammarMeaning('bright; clear; distinct')).toBe(false);
  });
});

describe('the entry shown with the fitting sense first', () => {
  const entry: DictionaryEntry = {
    word: '的',
    phonetic: '',
    definitions: [
      { partOfSpeech: 'Adjective', text: 'bright; clear; distinct' },
      { partOfSpeech: 'Particle', text: 'genitive case marker' },
    ],
  };
  const same = 'some delicious wild grass';

  it('moves the fitting sense first and keeps the others after it', () => {
    const shown = entryFittingSentence(entry, { whole: same, without: same, to: 'en' });
    expect(shown.definitions.map((d) => d.text)).toEqual(['genitive case marker', 'bright; clear; distinct']);
  });

  it('keeps the entry as it is without a translation or a fit', () => {
    expect(entryFittingSentence(entry, null)).toBe(entry);
    expect(entryFittingSentence(entry, { whole: 'a red car', without: 'a car', to: 'en' })).toBe(entry);
  });

  it("fits a form's dictionary-form senses when the form has none of its own", () => {
    const form: DictionaryEntry = {
      word: 'era',
      phonetic: '',
      definitions: [{ partOfSpeech: 'Verb', text: 'first/third-person singular imperfect indicative of ser', formOf: true }],
      lemma: 'ser',
      lemmaDefinitions: [
        { partOfSpeech: 'Noun', text: 'essence, nature' },
        { partOfSpeech: 'Verb', text: 'to be' },
      ],
    };
    const shown = entryFittingSentence(form, { whole: 'The letter was elegant', without: 'The letter elegant', to: 'en' });
    expect(shown.lemmaDefinitions!.map((d) => d.text)).toEqual(['to be', 'essence, nature']);
    expect(shown.definitions).toBe(form.definitions);
  });
});

describe('a word with no entry, read off the sentence translation', () => {
  it('gives the words the word adds', () => {
    expect(wordFromSentence({ whole: 'Go find the sun.', without: 'Go find.', to: 'en' })).toBe('the sun');
  });

  it('gives nothing without the translation without the word', () => {
    expect(wordFromSentence({ whole: 'Go find the sun.', without: null, to: 'en' })).toBeNull();
    expect(wordFromSentence(null)).toBeNull();
  });

  it('cuts the sentence at the word', () => {
    expect(splitAtWord('Nadaban en el estanque.', 'es', (key) => key === 'estanque')).toEqual({
      sentence: 'Nadaban en el estanque.',
      before: 'Nadaban en el ',
      after: '.',
    });
    expect(splitAtWord('Nadaban en el estanque.', 'es', () => false)).toBeNull();
  });
});

describe('Korean nouns with the polite suffix 님', () => {
  it('looks up 해님 as 해 when 해님 has no entry, and 해님께 as 해님, then 해', () => {
    expect(koreanForms('해님')).toContain('해');
    expect(koreanForms('해님께')).toEqual(['해님', '해']);
  });

  it('leaves 님 alone', () => {
    expect(koreanForms('님')).toEqual([]);
  });
});

describe("a sense's first gloss, as Practice asks it", () => {
  it('leaves out the labels in brackets before it: 他 is "he"', async () => {
    const { firstGloss } = await import('../src/practice/choices');
    expect(firstGloss('(chiefly Mandarin, Jin, Xiang, dialectal Wu, originally gender-neutral; now chiefly male) he; him')).toBe('he');
    expect(firstGloss('(informal) Used to express multiplication or addition.')).toBe('Used to express multiplication or addition.');
    expect(firstGloss('time (the progress of existence; duration)')).toBe('time (the progress of existence; duration)');
    expect(firstGloss('bright; clear; distinct')).toBe('bright');
    expect(firstGloss('(dated)')).toBe('dated');
  });
});

describe('a form that is also a word of its own: era', () => {
  it('puts ser\'s "to be" first when the sentence says "was", and keeps "era, age" after it', () => {
    const era: DictionaryEntry = {
      word: 'era',
      phonetic: '',
      definitions: [
        { partOfSpeech: 'Noun', text: 'era, age' },
        { partOfSpeech: 'Verb', text: 'first/third-person singular imperfect indicative of ser', formOf: true },
      ],
      lemma: 'ser',
      lemmaDefinitions: [
        { partOfSpeech: 'Verb', text: 'to be (essentially or identified as)' },
        { partOfSpeech: 'Verb', text: 'to happen, to take place' },
      ],
    };
    const shown = entryFittingSentence(era, { whole: 'The handwriting was elegant', without: 'The handwriting elegant', to: 'en' });
    expect(shown.definitions.filter((d) => !d.formOf).map((d) => d.text)).toEqual(['to be (essentially or identified as)', 'era, age']);
    expect(shown.lemmaDefinitions!.map((d) => d.text)).toEqual(['to happen, to take place']);
    expect(entryFittingSentence(era, { whole: 'a new era', without: 'a new', to: 'en' })).toBe(era);
  });
});
