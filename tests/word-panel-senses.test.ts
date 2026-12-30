// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { shownLemma, wordOfMeaning, wordSenses } from '../src/app/components/word-panel/senses';
import { meaningParts } from '../src/dictionary/explanation';
import type { DictionaryEntry } from '../src/types';

describe('meaningParts', () => {
  it('splits the explanation in brackets after a gloss from the gloss', () => {
    expect(meaningParts('time (the indefinite continued progress of existence)')).toEqual({ gloss: 'time', explanation: 'the indefinite continued progress of existence' });
  });

  it('leaves a meaning without a closing explanation whole', () => {
    expect(meaningParts('house')).toEqual({ gloss: 'house', explanation: '' });
    expect(meaningParts('(colloquial) mate')).toEqual({ gloss: '(colloquial) mate', explanation: '' });
    expect(meaningParts('a sort (of) thing')).toEqual({ gloss: 'a sort (of) thing', explanation: '' });
  });

  it('keeps a short bracket that is part of the meaning, and splits off only the explanation after it', () => {
    // Korean 날아오다 read "to fly", which is 날다 (Ane, 15 Dec 2026).
    expect(meaningParts('to fly (here) (towards a destination)')).toEqual({ gloss: 'to fly (here)', explanation: 'towards a destination' });
    expect(meaningParts('to fly (here)')).toEqual({ gloss: 'to fly (here)', explanation: '' });
    expect(meaningParts('father (parent)')).toEqual({ gloss: 'father', explanation: 'parent' });
    expect(meaningParts('to put (something) on (so that it covers)')).toEqual({ gloss: 'to put (something) on', explanation: 'so that it covers' });
  });
});

describe('wordSenses with the senses the gloss leaves out', () => {
  it('lists them after the gloss, each on its own, and the dictionary says none of them twice', () => {
    const entry = { word: '被', phonetic: '', definitions: [{ partOfSpeech: 'Preposition', text: 'by' }, { partOfSpeech: 'Noun', text: 'wig' }] };
    const senses = wordSenses(entry, 'bèi\tquilt; to cover (with)', ['quilt', 'by', '(indicates passive-voice clauses)', 'to cover (with)']);
    expect(senses.map((s) => s.text)).toEqual(['quilt; to cover (with)', 'by', '(indicates passive-voice clauses)', 'wig']);
  });
});

describe('a form of two dictionary forms ("una voz baja": bajo "low", and bajar; 10 Dec 2026)', () => {
  const baja: DictionaryEntry = {
    word: 'baja',
    phonetic: '',
    definitions: [
      { partOfSpeech: 'Noun', text: 'casualty, loss' },
      { partOfSpeech: 'Verb', text: 'third-person singular present indicative of bajar', formOf: true, lemma: 'bajar' },
      { partOfSpeech: 'Adjective', text: 'feminine singular of bajo', formOf: true, lemma: 'bajo' },
    ],
    lemmaDefinitions: [
      { partOfSpeech: 'Verb', text: 'to go down', of: 'bajar' },
      { partOfSpeech: 'Adjective', text: 'low', of: 'bajo' },
    ],
  };

  it('offers first the meanings of the word its level follows', () => {
    expect(wordSenses(baja, undefined, [], 'bajo').map((s) => s.text)).toEqual(['low', 'to go down', 'casualty, loss']);
    expect(wordSenses(baja, undefined, [], 'bajar').map((s) => s.text)).toEqual(['to go down', 'low', 'casualty, loss']);
  });

  it('names the dictionary form of the meaning shown', () => {
    const [low, down] = wordSenses(baja, undefined, [], 'bajo');
    expect(shownLemma(baja, 'baja', low!)).toBe('bajo');
    expect(shownLemma(baja, 'baja', down!)).toBe('bajar');
    expect(shownLemma(baja, 'baja', { text: 'casualty, loss', partOfSpeech: 'noun' })).toBeNull();
  });
});

describe('the dictionary word whose meaning is shown, which gives the word in focus its level (Ane, 28 Dec 2026)', () => {
  const entry = (word: string, own: string[], lemma?: string, ofLemma: string[] = []): DictionaryEntry => ({
    word,
    phonetic: '',
    definitions: [...own.map((text) => ({ partOfSpeech: 'Noun', text })), ...(lemma ? [{ partOfSpeech: 'Noun', text: `form of ${lemma}`, formOf: true as const, lemma }] : [])],
    lemmaDefinitions: ofLemma.map((text) => ({ partOfSpeech: 'Noun', text, of: lemma! })),
  });
  const meant = (language: string, asked: DictionaryEntry, usual: string, marked: boolean, text: string) =>
    wordOfMeaning(asked, { language, word: asked.word, lookedUp: asked.word, usual, marked }, wordSenses(asked, undefined, [], usual).find((sense) => sense.text === text)!);

  it('is the usual word where both words have the definition ("птаха": птах "bird", and a noun of its own, "bird")', () => {
    const bird = entry('птаха', ['bird'], 'птах', ['bird']);
    expect(meant('uk', bird, 'птах', true, 'bird')).toBe('птах');
    expect(meant('uk', bird, 'птах', false, 'bird')).toBe('птах');
    expect(meant('uk', bird, 'птаха', true, 'bird')).toBe('птаха');
  });

  it('is the usual word where its line and the definition stand under one heading (puhuminen, "verbal noun of puhua", "talking")', () => {
    const talking: DictionaryEntry = {
      word: 'puhuminen',
      phonetic: '',
      definitions: [
        { partOfSpeech: 'Noun', text: 'verbal noun of puhua', formOf: true, lemma: 'puhua', group: 0 },
        { partOfSpeech: 'Noun', text: 'talking, speaking', group: 0 },
      ],
      lemmaDefinitions: [{ partOfSpeech: 'Verb', text: 'to speak', of: 'puhua' }],
    };
    expect(meant('fi', talking, 'puhua', true, 'talking, speaking')).toBe('puhua');
    const underAnother = { ...talking, definitions: talking.definitions.map((d, group) => ({ ...d, group })) };
    expect(meant('fi', underAnother, 'puhua', true, 'talking, speaking')).toBe('puhuminen');
  });

  it('is the usual word of a marked spelling whose page does not name it (śpiewać, listed under zaśpiewać)', () => {
    const sing = entry('śpiewać', ['to sing']);
    expect(meant('pl', sing, 'zaśpiewać', true, 'to sing')).toBe('zaśpiewać');
    // Unmarked, it shows no level that could be lost, and a level given now is its own.
    expect(meant('pl', sing, 'zaśpiewać', false, 'to sing')).toBe('śpiewać');
  });

  it('is the usual word where HiLight defines a spelling that the dictionary only calls a form (свої "own", of свій)', () => {
    const line = { partOfSpeech: 'Pronoun', text: 'plural of свій', formOf: true as const, lemma: 'свій' };
    const own = { partOfSpeech: 'Determiner', text: 'own (my own, your own)', ownSense: true as const };
    const ofLemma = [{ partOfSpeech: 'Pronoun', text: "one's, my, his", of: 'свій' }];
    const form: DictionaryEntry = { word: 'свої', phonetic: '', definitions: [own, line], lemma: 'свій', lemmaDefinitions: ofLemma };
    expect(meant('uk', form, 'свій', true, own.text)).toBe('свій');
    expect(meant('uk', form, 'свій', false, own.text)).toBe('свій');
    // One that is a word in the dictionary too may be meant.
    const alsoAWord = { ...form, definitions: [own, line, { partOfSpeech: 'Noun', text: 'family' }] };
    expect(meant('uk', alsoAWord, 'свій', true, own.text)).toBe('свої');
  });

  it('is the other word where the definition is that one\'s alone ("una mata", a shrub, not a form of matar)', () => {
    const shrub = entry('mata', ['shrub'], 'matar', ['to kill']);
    expect(meant('es', shrub, 'matar', true, 'shrub')).toBe('mata');
    expect(meant('es', shrub, 'matar', true, 'to kill')).toBe('matar');
  });
});
