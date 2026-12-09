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

  it('keeps the classes in order when all are labelled: Spanish padre stays "father", not the adjective "cool"', () => {
    const padre: DictionaryEntry = {
      word: 'padre',
      phonetic: '',
      definitions: [
        { partOfSpeech: 'Noun', text: 'father, parent', qualified: true },
        { partOfSpeech: 'Adjective', text: 'cool, acceptable, easy', qualified: true },
      ],
    };
    expect(wordSenses(padre).map((s) => s.text)).toEqual(['father, parent', 'cool, acceptable, easy']);
  });

  it('puts a class with plain senses before one whose senses are all labelled: Spanish va is ir\'s "to go" before "okay"', () => {
    const va: DictionaryEntry = {
      word: 'va',
      phonetic: '',
      lemma: 'ir',
      lemmaDefinitions: [{ partOfSpeech: 'Verb', text: 'to go' }],
      definitions: [
        { partOfSpeech: 'Verb', text: 'third-person singular present indicative of ir', formOf: true, lemma: 'ir' },
        { partOfSpeech: 'Interjection', text: 'okay', qualified: true },
      ],
    };
    expect(wordSenses(va).map((s) => s.text)).toEqual(['to go', 'okay']);
  });

  it('lists the name of a letter after the word\'s other senses: Spanish a is "to"', () => {
    const a: DictionaryEntry = {
      word: 'a',
      phonetic: '',
      definitions: [
        { partOfSpeech: 'Noun', text: 'Name of the letter A.' },
        { partOfSpeech: 'Preposition', text: 'to' },
      ],
    };
    expect(wordSenses(a).map((s) => s.text)).toEqual(['to', 'Name of the letter A.']);
    const e: DictionaryEntry = { word: 'e', phonetic: '', definitions: [{ partOfSpeech: 'Noun', text: 'The name of the Latin script letter E/e.' }, { partOfSpeech: 'Conjunction', text: 'and' }] };
    expect(wordSenses(e)[0]?.text).toBe('and');
  });

  it("keeps the word's own senses before its dictionary form's, labelled or not: Polish mama is \"mum\"", () => {
    const mama: DictionaryEntry = {
      word: 'mama',
      phonetic: '',
      lemma: 'mamka',
      lemmaDefinitions: [{ partOfSpeech: 'Noun', text: 'wetnurse' }],
      definitions: [
        { partOfSpeech: 'Noun', text: 'mum, mom, mother', qualified: true },
        { partOfSpeech: 'Noun', text: 'diminutive of mamka', formOf: true, lemma: 'mamka', qualified: true },
      ],
    };
    expect(wordSenses(mama)[0]?.text).toBe('mum, mom, mother');
  });
});
