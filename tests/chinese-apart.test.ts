import { describe, expect, it } from 'vitest';
import { keptApart } from '../src/text/analysers/chinese-apart';
import { aroundEndings, chineseEndingMeaning } from '../src/text/analysers/chinese-endings';
import { parseHanziTable } from '../src/text/analysers/hanzi-entries';

const table = parseHanziTable('转\t\tzhuǎn\tto turn');

const apart = (text: string, word: string) => {
  const characters = [...text];
  const from = text.indexOf(word);
  return keptApart(characters, from, from + [...word].length);
};

describe('words kept apart for the grammar around them (18 Dec 2026)', () => {
  it('cuts 对……来说, 把 before its object, X来X去 and a verb turning a body part', () => {
    expect(apart('对我来说这很难', '对我来说')).toBe(true);
    expect(apart('他把门关上了', '把门')).toBe(true);
    expect(apart('门的把手坏了', '把手')).toBe(false);
    expect(keptApart([...'把门帘拉开'], 0, 2, (word) => word === '门帘')).toBe(false);
    expect(apart('他想来想去', '想来')).toBe(true);
    expect(apart('他想来北京', '想来')).toBe(false);
    expect(apart('他转过头看我', '过头')).toBe(true);
    expect(apart('玩过头了', '过头')).toBe(false);
  });

  it('reads 过 before a body part as the direction "over"', () => {
    expect(aroundEndings({ text: '转', gloss: 'to turn' }, '他', ['过', '头'], table)).toEqual({ endings: ['+过/ZH'], covered: 1 });
    expect(chineseEndingMeaning('+过')).toBe('over, across; past');
  });
});
