import { describe, expect, it } from 'vitest';
import { meaningParts } from '../src/app/components/word-panel/senses';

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
