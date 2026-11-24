import { describe, expect, it } from 'vitest';
import { groupWords } from '../src/vocab/groups';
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
});
