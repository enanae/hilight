import { describe, expect, it } from 'vitest';
import { asFilling, fillDefinition } from '../src/phrases/pattern-filling';

describe('fillDefinition', () => {
  it('fills the first sense with as many places as gaps, and keeps the rest for under it', () => {
    expect(fillDefinition('while …, taking the chance when …', ['the hippo comes out of the water to eat grass'])).toEqual({
      parts: [{ text: 'while ' }, { gap: 'the hippo comes out of the water to eat grass' }],
      rest: 'taking the chance when …',
    });
  });

  it('fills two gaps in order', () => {
    expect(fillDefinition('not only … but also …', ['cheap', 'good'])?.parts).toEqual([
      { text: 'not only ' },
      { gap: 'cheap' },
      { text: ' but also ' },
      { gap: 'good' },
    ]);
  });

  it('takes a doing word in brackets as a place', () => {
    expect(fillDefinition('(do) again', ['lose'])?.parts).toEqual([{ gap: 'lose' }, { text: ' again' }]);
    expect(fillDefinition('have just (done)', ['arrived'])?.parts).toEqual([{ text: 'have just ' }, { gap: 'arrived' }]);
  });

  it('puts one gap after a sense that has no place', () => {
    expect(fillDefinition('must, have to', ['go'])).toEqual({ parts: [{ text: 'must ' }, { gap: 'go' }], rest: 'have to' });
  });

  it('puts no gap after a sense that is a note in brackets (了, ei + verb)', () => {
    expect(fillDefinition('(the action is done: did, has done)', ['eat'])).toBeNull();
    expect(fillDefinition('(turns the sentence into a yes-or-no question)', ['go'])).toBeNull();
    expect(fillDefinition('do it (an order, as from a parent or teacher)', ['eat'])).toBeNull();
    expect(fillDefinition("not (ei takes the person's ending, and the verb after it drops its own: en tiedä, I don't know)", ['know'])).toBeNull();
    expect(fillDefinition('I wonder (if) …', ['it rains'])?.parts).toEqual([{ text: 'I wonder (if) ' }, { gap: 'it rains' }]);
    expect(fillDefinition('look (like), seem', ['a dog'])?.parts).toEqual([{ text: 'look (like) ' }, { gap: 'a dog' }]);
  });

  it('gives nothing when the gaps do not fit, or one is empty', () => {
    expect(fillDefinition('as soon as, no sooner … than', ['look', 'understand'])).toBeNull();
    expect(fillDefinition('while …', [''])).toBeNull();
    expect(fillDefinition('while …', [])).toBeNull();
  });

  it('does not split inside brackets', () => {
    expect(fillDefinition('be (doing), be about to', ['reading'])).toEqual({ parts: [{ text: 'be ' }, { gap: 'reading' }], rest: 'be about to' });
  });
});

describe('asFilling', () => {
  it('takes the first sense without a leading "to"', () => {
    expect(asFilling('to keep, to maintain')).toBe('keep');
    expect(asFilling('grass')).toBe('grass');
  });
});
