import { describe, expect, it } from 'vitest';
import { asFilling, fillDefinition, unfilledDefinition } from '../src/phrases/pattern-filling';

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

describe('a word\'s definition takes the form its place asks for (17 Dec: "have just arrive")', () => {
  it('fills (done), (doing), (did) and (does) with the right English form', async () => {
    const { fillDefinition } = await import('../src/phrases/pattern-filling');
    const text = (definition: string, filling: string) => fillDefinition(definition, [filling], [true])!.parts.map((p) => ('gap' in p ? p.gap : p.text)).join('');
    expect(text('have just (done)', 'arrive')).toBe('have just arrived');
    expect(text('have just (done)', 'eat')).toBe('have just eaten');
    expect(text('stop (doing)', 'run')).toBe('stop running');
    expect(text('keep (doing)', 'try')).toBe('keep trying');
    expect(text('(did) again', 'stop')).toBe('stopped again');
    expect(text('(does) again', 'go out')).toBe('goes out again');
    expect(text('(do) again', 'arrive')).toBe('arrive again');
  });
  it('leaves words of the sentence\'s translation as they are', async () => {
    const { fillDefinition } = await import('../src/phrases/pattern-filling');
    const parts = fillDefinition('have just (done)', ['arrived'], [false])!.parts;
    expect(parts.map((p) => ('gap' in p ? p.gap : p.text)).join('')).toBe('have just arrived');
  });
});

describe('a definition that cannot be filled in shows one sense, the others on the short line (17 Dec: 的 was "a bit chaotic")', () => {
  it('parts the senses at a semicolon, keeping the commas of a sense and its examples together', () => {
    expect(unfilledDefinition('describes what comes after: 我的腳 my foot, 該死的河馬 the damned hippo; in older books, before a verb, it works like 地')).toEqual({
      parts: [{ text: 'describes what comes after: 我的腳 my foot, 該死的河馬 the damned hippo' }],
      rest: 'in older books, before a verb, it works like 地',
    });
  });

  it('keeps a definition of one sense whole, commas and all', () => {
    expect(unfilledDefinition('as soon as, no sooner … than')).toEqual({ parts: [{ text: 'as soon as, no sooner … than' }], rest: '' });
  });
});
