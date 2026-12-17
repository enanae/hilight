import { describe, expect, it } from 'vitest';
import { chineseEndingMeaning, chineseEndings } from '../src/text/analysers/chinese-endings';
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
});
