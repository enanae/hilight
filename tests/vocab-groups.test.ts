// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { groupWords } from '../src/vocab/groups';
import { nameOrder } from '../src/vocab/name-order';
import type { WordLevel } from '../src/types';

const w = (word: string, level: WordLevel['level'] = 1): WordLevel => ({ word, level });

describe('groupWords', () => {
  it('groups words that share a dictionary form', () => {
    const lemmas = new Map([['casas', 'casa'], ['casa', 'casa'], ['perros', 'perro']]);
    const groups = groupWords([w('casas'), w('perros'), w('casa')], lemmas);
    expect(groups).toEqual([
      { key: 'casa', words: [w('casa'), w('casas')] },
      { key: 'perro', words: [w('perros')] },
    ]);
  });

  it('puts a word with an unknown or null form in a group of its own key', () => {
    const lemmas = new Map<string, string | null>([['sol', null], ['hablo', 'hablar']]);
    const groups = groupWords([w('sol'), w('luna'), w('hablo')], lemmas);
    expect(groups.map((g) => g.key)).toEqual(['hablar', 'luna', 'sol']);
  });

  it("sorts in the language's own alphabet order: Norwegian Å after Z (R17)", () => {
    const groups = groupWords([w('år'), w('bok'), w('zoo'), w('arm')], new Map(), { counts: new Map(), order: 'alphabetical' }, nameOrder(['år', 'bok', 'zoo', 'arm'], 'nb'));
    expect(groups.map((g) => g.key)).toEqual(['arm', 'bok', 'zoo', 'år']);
  });

  it('joins a word whose form is unknown to the group named after it', () => {
    const groups = groupWords([w('gatos'), w('gato')], new Map([['gatos', 'gato']]));
    expect(groups).toEqual([{ key: 'gato', words: [w('gato'), w('gatos')] }]);
  });

  it('sorts groups by size, largest first, then alphabetically', () => {
    const lemmas = new Map([
      ['b1', 'b'], ['b2', 'b'],
      ['a1', 'a'], ['a2', 'a'],
      ['c1', 'c'], ['c2', 'c'], ['c3', 'c'],
    ]);
    const groups = groupWords(['z', 'b2', 'a1', 'c3', 'b1', 'c1', 'a2', 'c2', 'y'].map((x) => w(x)), lemmas);
    expect(groups.map((g) => g.key)).toEqual(['c', 'a', 'b', 'y', 'z']);
    expect(groups[0]?.words.map((x) => x.word)).toEqual(['c1', 'c2', 'c3']);
  });

  it('returns no groups for no words', () => {
    expect(groupWords([], new Map())).toEqual([]);
  });

  describe('with counts', () => {
    const lemmas = new Map([['casas', 'casa'], ['casa', 'casa']]);
    const counts = new Map([['casa', 2], ['casas', 5], ['perro', 6], ['gato', 1], ['sol', 6]]);
    const words = ['casa', 'casas', 'perro', 'gato', 'sol'].map((x) => w(x));

    it('ranks groups by the sum of their counts and lists their words by count, ties alphabetical', () => {
      const groups = groupWords(words, lemmas, { counts, order: 'frequency' });
      expect(groups.map((g) => [g.key, g.count])).toEqual([['casa', 7], ['perro', 6], ['sol', 6], ['gato', 1]]);
      expect(groups[0]?.words.map((x) => x.word)).toEqual(['casas', 'casa']);
    });

    it('breaks a tie between words of a group alphabetically', () => {
      const groups = groupWords([w('casas'), w('casa')], lemmas, { counts: new Map([['casa', 3], ['casas', 3]]), order: 'frequency' });
      expect(groups[0]?.words.map((x) => x.word)).toEqual(['casa', 'casas']);
    });

    it('counts a word missing from the map as 0', () => {
      const groups = groupWords([w('nuevo'), w('gato')], new Map(), { counts, order: 'frequency' });
      expect(groups.map((g) => [g.key, g.count])).toEqual([['gato', 1], ['nuevo', 0]]);
    });

    it('sorts groups and words alphabetically in A to Z order, keeping the sums', () => {
      const groups = groupWords(words, lemmas, { counts, order: 'alphabetical' });
      expect(groups.map((g) => [g.key, g.count])).toEqual([['casa', 7], ['gato', 1], ['perro', 6], ['sol', 6]]);
      expect(groups[0]?.words.map((x) => x.word)).toEqual(['casa', 'casas']);
    });

    it('leaves the order without counts unchanged and sets no sums', () => {
      const groups = groupWords(words, lemmas);
      expect(groups.map((g) => g.key)).toEqual(['casa', 'gato', 'perro', 'sol']);
      expect(groups.every((g) => g.count === undefined)).toBe(true);
    });
  });
});
