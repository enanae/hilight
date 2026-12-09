import { describe, expect, it } from 'vitest';
import { wordSenses } from '../src/app/components/word-panel/senses';
import type { DictionaryEntry } from '../src/types';

describe("the word panel's meanings, in the dictionary's order", () => {
  const lemmaDefinitions = [{ partOfSpeech: 'Verb', text: 'to be' }];

  it('puts the dictionary form\'s meanings first when the entry starts with the form ("era" is mostly ser)', () => {
    const era: DictionaryEntry = {
      word: 'era',
      phonetic: '',
      lemma: 'ser',
      lemmaDefinitions,
      definitions: [
        { partOfSpeech: 'Verb', text: 'first/third-person singular imperfect indicative of ser', formOf: true, lemma: 'ser' },
        { partOfSpeech: 'Noun', text: 'era, age' },
      ],
    };
    expect(wordSenses(era).map((s) => s.text)).toEqual(['to be', 'era, age']);
  });

  it("keeps the word's own meanings first when the form comes after them", () => {
    const entry: DictionaryEntry = {
      word: 'vino',
      phonetic: '',
      lemmaDefinitions: [{ partOfSpeech: 'Verb', text: 'to come' }],
      definitions: [
        { partOfSpeech: 'Noun', text: 'wine' },
        { partOfSpeech: 'Verb', text: 'third-person singular preterite indicative of venir', formOf: true, lemma: 'venir' },
      ],
    };
    expect(wordSenses(entry).map((s) => s.text)).toEqual(['wine', 'to come']);
  });

  it("lists a noun's labelled senses (old, of a trade) after its plain ones: assiette is \"plate\" first", () => {
    const assiette: DictionaryEntry = {
      word: 'assiette',
      phonetic: '',
      definitions: [
        { partOfSpeech: 'Noun', text: 'manner of being seated', qualified: true },
        { partOfSpeech: 'Noun', text: 'plate' },
      ],
    };
    expect(wordSenses(assiette).map((s) => s.text)).toEqual(['plate', 'manner of being seated']);
  });

  it("puts the dictionary form's plain senses before an old noun's: dit is dire's \"to say\" first", () => {
    const dit: DictionaryEntry = {
      word: 'dit',
      phonetic: '',
      lemma: 'dire',
      lemmaDefinitions: [{ partOfSpeech: 'Verb', text: 'to say' }],
      definitions: [
        { partOfSpeech: 'Noun', text: 'saying, maxim', qualified: true },
        { partOfSpeech: 'Verb', text: 'past participle of dire', formOf: true, lemma: 'dire' },
      ],
    };
    expect(wordSenses(dit).map((s) => s.text)[0]).toBe('to say');
  });

  it("keeps a verb's labelled senses in place, since \"transitive\" says nothing of how common a sense is", () => {
    const entry: DictionaryEntry = {
      word: 'tenir',
      phonetic: '',
      definitions: [
        { partOfSpeech: 'Verb', text: 'to hold', qualified: true },
        { partOfSpeech: 'Verb', text: 'to keep' },
      ],
    };
    expect(wordSenses(entry).map((s) => s.text)).toEqual(['to hold', 'to keep']);
  });
});
