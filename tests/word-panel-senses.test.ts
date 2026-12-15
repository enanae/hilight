// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { meaningParts, shownLemma, wordSenses } from '../src/app/components/word-panel/senses';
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
