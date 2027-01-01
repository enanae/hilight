// @vitest-environment node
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

  it('keeps a participle\'s own meaning first, also when its level follows the verb (ذَاهِب "going", Arabic starter check 18 Dec)', () => {
    const going: DictionaryEntry = {
      word: 'ذاهب',
      phonetic: '',
      lemma: 'ذَهَبَ',
      lemmaDefinitions: [{ partOfSpeech: 'Verb', text: 'to go, to travel', of: 'ذَهَبَ' }],
      definitions: [
        { partOfSpeech: 'Participle', text: 'active participle of ذَهَبَ (ḏahaba)', formOf: true, lemma: 'ذَهَبَ', group: 0 },
        { partOfSpeech: 'Participle', text: 'going', group: 0 },
      ],
    };
    expect(wordSenses(going, undefined, [], 'ذَهَبَ').map((s) => s.text)).toEqual(['going', 'to go, to travel']);
  });

  it('keeps the own meaning first of a noun or adjective made from a verb, unless its page begins with a form (27 Dec 2026)', () => {
    const coach: DictionaryEntry = {
      word: 'مدرب',
      phonetic: '',
      lemma: 'درب',
      lemmaDefinitions: [{ partOfSpeech: 'Noun', text: 'path, way', of: 'درب' }],
      definitions: [
        { partOfSpeech: 'Noun', text: 'active participle of دَرَّبَ (darraba)', formOf: true, lemma: 'درب', group: 0 },
        { partOfSpeech: 'Noun', text: 'trainer, coach', group: 0 },
      ],
    };
    expect(wordSenses(coach, undefined, [], 'درب').map((s) => s.text)).toEqual(['trainer, coach', 'path, way']);
    const tire: DictionaryEntry = {
      word: 'tire',
      phonetic: '',
      lemma: 'tirer',
      lemmaDefinitions: [{ partOfSpeech: 'Verb', text: 'to pull', of: 'tirer' }],
      definitions: [
        { partOfSpeech: 'Verb', text: 'third-person singular present of tirer', formOf: true, lemma: 'tirer', group: 0 },
        { partOfSpeech: 'Noun', text: 'pulling', group: 1 },
        { partOfSpeech: 'Noun', text: 'verbal noun of tirer; pulling', formOf: true, group: 1 },
      ],
    };
    expect(wordSenses(tire, undefined, [], 'tirer').map((s) => s.text)).toEqual(['to pull', 'pulling']);
  });

  it('puts what the page of an Indonesian verb with me- says before the word it is made from (memberikan "to give", 26 Dec 2026)', () => {
    const give: DictionaryEntry = {
      word: 'memberikan',
      phonetic: '',
      lemma: 'berikan',
      lemmaDefinitions: [{ partOfSpeech: 'Verb', text: 'to fish' }],
      definitions: [
        { partOfSpeech: 'Verb', text: 'active of berikan', formOf: true, lemma: 'berikan' },
        { partOfSpeech: 'Verb', text: 'to give' },
      ],
    };
    expect(wordSenses(give, undefined, [], 'berikan').map((s) => s.text)).toEqual(['to give', 'to fish']);
  });

  it('puts the verb of a feminine participle last, also when its level follows the verb (rotta "course", 26 Dec 2026)', () => {
    const rotta: DictionaryEntry = {
      word: 'rotta',
      phonetic: '',
      lemma: 'rotto',
      lemmaDefinitions: [
        { partOfSpeech: 'Adjective', text: 'broken', of: 'rotto' },
        { partOfSpeech: 'Verb', text: 'to break', of: 'rompere', ofParticiplesVerb: true },
      ],
      definitions: [
        { partOfSpeech: 'Noun', text: 'course, route' },
        { partOfSpeech: 'Adjective', text: 'feminine singular of rotto', formOf: true, lemma: 'rotto' },
      ],
    };
    expect(wordSenses(rotta).map((s) => s.text)).toEqual(['course, route', 'broken', 'to break']);
    expect(wordSenses(rotta, undefined, [], 'rompere').map((s) => s.text)).toEqual(['course, route', 'broken', 'to break']);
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

  it('puts the dictionary form\'s meanings first when its line comes first: Spanish va is ir\'s "to go", then "okay"', () => {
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

  it('keeps a labelled first sense first: Turkish kuş is "bird", though its line has a label ("zoology")', () => {
    const kus: DictionaryEntry = {
      word: 'kuş',
      phonetic: '',
      definitions: [
        { partOfSpeech: 'Noun', text: 'bird, fowl', qualified: true },
        { partOfSpeech: 'Noun', text: 'a triangular piece of fabric added to the underarm' },
      ],
    };
    expect(wordSenses(kus)[0]?.text).toBe('bird, fowl');
  });

  describe('with the word its level follows (Ane, 10 Dec: the colour and the definition are about one word)', () => {
    const vino: DictionaryEntry = {
      word: 'vino',
      phonetic: '',
      lemmaDefinitions: [{ partOfSpeech: 'Verb', text: 'to come' }],
      definitions: [
        { partOfSpeech: 'Noun', text: 'wine' },
        { partOfSpeech: 'Verb', text: 'third-person singular preterite indicative of venir', formOf: true, lemma: 'venir' },
      ],
    };
    const van: DictionaryEntry = {
      word: 'van',
      phonetic: '',
      lemmaDefinitions: [{ partOfSpeech: 'Verb', text: 'to go' }],
      definitions: [
        { partOfSpeech: 'Noun', text: 'van (vehicle)' },
        { partOfSpeech: 'Verb', text: 'third-person plural present indicative of ir', formOf: true, lemma: 'ir' },
      ],
    };

    it('puts the followed dictionary form\'s meanings first, though the dictionary lists the word\'s own first', () => {
      expect(wordSenses(van, undefined, [], 'ir').map((s) => s.text)).toEqual(['to go', 'van (vehicle)']);
      expect(wordSenses(vino, undefined, [], 'venir').map((s) => s.text)).toEqual(['to come', 'wine']);
    });

    it("keeps the word's own meanings first when its level is its own", () => {
      expect(wordSenses(vino, undefined, [], 'vino').map((s) => s.text)).toEqual(['wine', 'to come']);
    });
  });

  it("puts HiLight's own short definition of a grammar word first, before its dictionary form's (round 8: Italian Il is \"the\", not lo's \"it\")", () => {
    const il: DictionaryEntry = {
      word: 'il',
      phonetic: '',
      lemma: 'lo',
      lemmaDefinitions: [{ partOfSpeech: 'Pronoun', text: 'it, this or that thing', of: 'lo' }],
      definitions: [
        { partOfSpeech: 'Article', text: 'the (before a masculine singular word)', ownSense: true },
        { partOfSpeech: 'Article', text: 'masculine singular of lo', formOf: true, lemma: 'lo' },
      ],
    };
    expect(wordSenses(il, undefined, [], 'lo').map((s) => s.text)).toEqual(['the (before a masculine singular word)', 'it, this or that thing']);
  });
});


describe("HiLight's own definitions beside the analyser's gloss", () => {
  it('keeps the first of them where the gloss says the same (25 Dec 2026)', () => {
    const own = (text: string) => ({ partOfSpeech: 'Verb', text, ownSense: true as const });
    const sit = { word: '坐', phonetic: '', definitions: [own('to sit'), own('to take (a bus, a train)')] };
    expect(wordSenses(sit, 'zuò\tto sit; to take a seat').map((sense) => sense.text)).toEqual(['to sit', 'to take (a bus, a train)', 'to sit; to take a seat']);
  });
});
