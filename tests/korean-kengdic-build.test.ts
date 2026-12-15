// @vitest-environment node
import { describe, expect, it } from 'vitest';
// @ts-expect-error: a build tool written in plain JavaScript.
import { cleanDefinition, readsAs } from '../tools/build-korean-kengdic-glosses.mjs';

describe("cleaning Kengdic's definitions", () => {
  it('writes out its short forms and drops what is not a definition to show', () => {
    expect(cleanDefinition('to stick it out, to endure sth')).toBe('to stick it out, to endure something');
    expect(cleanDefinition('a bad feeling of resentment, malice [towards sb]')).toBe('a bad feeling of resentment, malice [towards someone]');
    expect(cleanDefinition('Tourist area')).toBe('tourist area');
    expect(cleanDefinition('mid- to long-term, mid- to long-term')).toBe('mid- to long-term');
    expect(cleanDefinition('Gordon')).toBeNull();
    expect(cleanDefinition('your lips feel dry')).toBeNull();
    expect(cleanDefinition('wife of 박정희')).toBeNull();
  });

  it('keeps a row only when its Hanja reads as the word', () => {
    const readings = new Map([['天', new Set(['천'])], ['運', new Set(['운'])], ['重', new Set(['중'])], ['裝', new Set(['장'])], ['備', new Set(['비'])], ['力', new Set(['력'])]]);
    expect(readsAs('天運', '천운', readings)).toBe(true);
    expect(readsAs('重裝備', '중장기', readings)).toBe(false);
    // A word's first syllable follows the initial-sound rule: 力 is 력 inside a word, 역 at its start.
    expect(readsAs('力', '역', readings)).toBe(true);
  });
});

describe('words Kengdic knows two meanings of', () => {
  it('are left out, as its definition may be the other word\'s', async () => {
    // @ts-expect-error: a build tool written in plain JavaScript.
    const { twoMeanings } = await import('../tools/build-korean-kengdic-glosses.mjs');
    const row = (hanja: string[], gloss: string) => ({ hanja, gloss });
    expect(twoMeanings([row(['道家'], 'a meeting hall'), row(['都家'], '')], [row(['道家'], 'a meeting hall')], ['a meeting hall'])).toBe(true);
    expect(twoMeanings([], [], ['with a microphone', 'micro'])).toBe(true);
    expect(twoMeanings([row(['天運'], 'destiny, fortune')], [row(['天運'], 'destiny, fortune')], ['destiny, fortune'])).toBe(false);
  });
});
