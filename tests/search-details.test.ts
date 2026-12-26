/** What a row of Vocabulary is found by besides its spelling (use-search-details.ts): its definition and its reading. */
import { describe, expect, it } from 'vitest';
import { matchesDetails, searchedDefinition, searchedReading } from '../src/app/components/vocab/use-search-details';

const row = (definition: string, reading = '') => ({ definition: searchedDefinition(definition), reading: searchedReading(reading) });

describe('a word searched for by its definition', () => {
  it('is found by a word of it, or several in a row, in any letter case', () => {
    const roar = row('to bark, to howl');
    for (const typed of ['howl', 'Howl', 'to howl', 'bark to']) expect(matchesDetails(roar, typed), typed).toBe(true);
  });

  it('is found by the start of a word, not by its middle, nor by one or two letters', () => {
    expect(matchesDetails(row('giraffe'), 'gir')).toBe(true);
    for (const typed of ['raff', 'gi', 'g', '  ']) expect(matchesDetails(row('giraffe'), typed), typed).toBe(false);
    expect(matchesDetails(row('one million'), 'lion')).toBe(false);
  });
});

describe('a word searched for by how it sounds', () => {
  it.each([
    ['chángjǐnglù', 'changjinglu'],
    ['chángjǐnglù', 'chang jing'],
    ["nǚ'ér", 'nver'],
    ["nǚ'ér", 'nuer'],
    ['ほえる', 'ほえ'],
    ['ほえる', 'ホエ'],
    ['ライオン', 'らいおん'],
  ])('%s is found by %s', (reading, typed) => {
    expect(matchesDetails(row('', reading), typed)).toBe(true);
  });

  it('is found from its start only, and not by one letter', () => {
    expect(matchesDetails(row('', 'chángjǐnglù'), 'jinglu')).toBe(false);
    expect(matchesDetails(row('', 'ほえる'), 'ほ')).toBe(false);
  });

  it('is not found before its details are read', () => {
    expect(matchesDetails(undefined, 'giraffe')).toBe(false);
  });
});
