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
});
