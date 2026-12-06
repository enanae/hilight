import { describe, expect, it } from 'vitest';
import { bandRows, withIgnore } from '../src/app/components/word-panel/LevelBand';

const named = (...names: string[]) => names;
const rows = (names: string[]) => bandRows(names, (name) => name);

describe("the level band's rows", () => {
  it('keeps three, or four short names, in one row', () => {
    expect(rows(named('Unknown', 'Learning', 'Known'))).toEqual([['Unknown', 'Learning', 'Known']]);
    expect(rows(named('Unknown', 'Learning', 'Familiar', 'Known'))).toEqual([['Unknown', 'Learning', 'Familiar', 'Known']]);
  });

  it('puts four in two rows of two when a name would be cut ("Useful nouns")', () => {
    expect(rows(named('Unknown', 'Learning', 'Useful nouns', 'Known'))).toEqual([
      ['Unknown', 'Learning'],
      ['Useful nouns', 'Known'],
    ]);
  });

  it('puts five or six in rows of three', () => {
    expect(rows(named('a', 'b', 'c', 'd', 'e'))).toEqual([['a', 'b', 'c'], ['d', 'e']]);
  });
});

describe("Ignore's place in the level band (R18 Q7)", () => {
  const ignored = (rows: string[][]) => withIgnore(rows, (name) => name);
  it('ends the last row when two levels or three short names are in it, else takes a row of its own', () => {
    expect(ignored([['Unknown', 'Learning', 'Known']])).toEqual([['Unknown', 'Learning', 'Known', null]]);
    expect(ignored([['Unknown', 'Learning', 'Familiar', 'Known']])).toEqual([['Unknown', 'Learning', 'Familiar', 'Known'], [null]]);
    expect(ignored([['a', 'b'], ['c', 'd']])).toEqual([['a', 'b'], ['c', 'd', null]]);
    expect(ignored([['a', 'b', 'c'], ['Almost there', 'e', 'f']])).toEqual([['a', 'b', 'c'], ['Almost there', 'e', 'f'], [null]]);
  });
});
