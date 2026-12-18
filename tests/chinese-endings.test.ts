import { describe, expect, it } from 'vitest';
import { aroundEndings, chineseEndingMeaning, chineseEndings, splitEnding } from '../src/text/analysers/chinese-endings';
import { parseHanziTable } from '../src/text/analysers/hanzi-entries';
import { shownEndings } from '../src/text/analysers/korean-endings';

// A small single-character table: 看 and 拿 are verbs, 以 is read here first as a preposition.
const table = parseHanziTable(['看\t\tkàn\tto see; to look at', '拿\t\tná\tto hold; to take', '以\t\tyǐ\tby means of; to use'].join('\n'));

describe('chinese verb endings', () => {
  it('reads a result or a direction after a verb', () => {
    expect(chineseEndings('看见', 'to see', table)).toEqual(['见/ZH']);
    expect(chineseEndings('拿出來', 'to take out', table)).toEqual(['出來/ZH']);
    expect(chineseEndingMeaning('见')).toBe('perceived (seen, heard)');
  });

  it("reads 得 and 不 between a verb and its ending as can and can't, whatever the definition says", () => {
    expect(chineseEndings('看不懂', 'unable to understand', table)).toEqual(['不懂/ZH']);
    expect(chineseEndingMeaning('不懂')).toBe("can't understand");
    expect(chineseEndingMeaning('得过去')).toBe('can get over, get by');
  });

  it('leaves alone words that are not a verb with an ending', () => {
    // Not a verb: "the past".
    expect(chineseEndings('过去', 'the past', table)).toEqual([]);
    // A two-character word with a second verb of the same sense: 演出 "to perform", not "out".
    expect(chineseEndings('演出', 'to act (in a play); to perform', table)).toEqual([]);
    // A sense that is not the sum of its parts.
    expect(chineseEndings('看不起', 'to look down upon', table)).toEqual([]);
    expect(chineseEndings('对不起', 'sorry', table)).toEqual([]);
  });

  it('shows the ending in the word panel row with what it adds', () => {
    expect(shownEndings('不懂/ZH')).toEqual([{ text: '…不懂', meaning: "can't understand" }]);
  });

  it('reads a result or direction printed as a word of its own after any verb (吃 下, 量 好, 看 不 到)', () => {
    // A third of the Chinese misses in modern stories, 17 Dec 2026: each pattern knew only its own list of verbs.
    expect(splitEnding({ text: '看' }, '好', null, table)).toBe('好/ZH');
    expect(splitEnding({ text: '量好', gloss: 'to measure' }, '下', '了', table)).toBe('下/ZH');
    expect(splitEnding({ text: '看' }, '不', '到', table)).toBe('不到/ZH');
    expect(splitEnding({ text: '看' }, '不到', '彩', table)).toBe('不到/ZH');
    expect(chineseEndingMeaning('下')).toBe('down; off');
  });

  it('knows the commoner results in web novels too (拿 稳, 看 不 明白), 18 Dec 2026', () => {
    expect(splitEnding({ text: '拿' }, '稳', null, table)).toBe('稳/ZH');
    expect(splitEnding({ text: '看' }, '不', '明白', table)).toBe('不明白/ZH');
    expect(chineseEndingMeaning('不明白')).toBe("can't figure out");
  });

  it('leaves alone what is not a verb with its result: aspect words, 來/去, a noun or preposition before', () => {
    expect(splitEnding({ text: '看' }, '过', null, table)).toBeNull();
    expect(splitEnding({ text: '拿' }, '来', null, table)).toBeNull();
    expect(splitEnding({ text: '以' }, '上', null, table)).toBeNull();
    expect(splitEnding({ text: '房子', gloss: 'house' }, '上', null, table)).toBeNull();
    expect(splitEnding({ text: '看' }, null, null, table)).toBeNull();
    expect(splitEnding({ text: '有', gloss: 'to have' }, '好', null, table)).toBeNull();
    expect(splitEnding({ text: '走路', gloss: 'to walk' }, '走', null, table)).toBeNull();
    expect(splitEnding({ text: '看' }, '不', '起', table)).toBeNull();
  });

  it('puts 了, 着 and 过, 一 before a quick move and a verb said twice in the verb\'s row (Ane, 18 Dec 2026)', () => {
    expect(aroundEndings({ text: '看' }, null, ['了', '书', null], table)).toEqual({ endings: ['了/ZH'], covered: 1 });
    expect(aroundEndings({ text: '看' }, null, ['不', '到', '了', '他'], table)).toEqual({ endings: ['不到/ZH', '了/ZH'], covered: 3 });
    expect(aroundEndings({ text: '看' }, null, ['了', null], table)).toEqual({ endings: [], covered: 0 });
    expect(aroundEndings({ text: '拿' }, null, ['了', '过来', null], table)).toEqual({ endings: ['了/ZH', '过来/ZH'], covered: 2 });
    expect(aroundEndings({ text: '看' }, null, ['看', '他'], table)).toEqual({ endings: ['=看/ZH'], covered: 1 });
    expect(aroundEndings({ text: '摆手', gloss: 'to wave one\'s hand' }, '一', [null], table).endings).toEqual(['一…/ZH']);
    expect(chineseEndingMeaning('了')).toBe('done: did, has done');
    expect(chineseEndingMeaning('一…')).toBe('one quick move; as soon as');
    expect(shownEndings('一…/ZH =看/ZH')).toEqual([
      { text: '一…', meaning: 'one quick move; as soon as' },
      { text: '…看', meaning: 'said twice: a little, give it a go' },
    ]);
  });
});
