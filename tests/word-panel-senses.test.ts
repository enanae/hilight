import { describe, expect, it } from 'vitest';
import { meaningParts, wordSenses } from '../src/app/components/word-panel/senses';

describe('meaningParts', () => {
  it('splits the explanation in brackets after a gloss from the gloss', () => {
    expect(meaningParts('time (the indefinite continued progress of existence)')).toEqual({ gloss: 'time', explanation: 'the indefinite continued progress of existence' });
  });

  it('leaves a meaning without a closing explanation whole', () => {
    expect(meaningParts('house')).toEqual({ gloss: 'house', explanation: '' });
    expect(meaningParts('(colloquial) mate')).toEqual({ gloss: '(colloquial) mate', explanation: '' });
    expect(meaningParts('a sort (of) thing')).toEqual({ gloss: 'a sort (of) thing', explanation: '' });
  });
});

describe('wordSenses with the senses the gloss leaves out', () => {
  it('lists them after the gloss, each on its own, and the dictionary says none of them twice', () => {
    const entry = { word: '被', phonetic: '', definitions: [{ partOfSpeech: 'Preposition', text: 'by' }, { partOfSpeech: 'Noun', text: 'wig' }] };
    const senses = wordSenses(entry, 'bèi\tquilt; to cover (with)', ['quilt', 'by', '(indicates passive-voice clauses)', 'to cover (with)']);
    expect(senses.map((s) => s.text)).toEqual(['quilt; to cover (with)', 'by', '(indicates passive-voice clauses)', 'wig']);
  });
});
