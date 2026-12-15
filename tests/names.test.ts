// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { findNames, NameCounter } from '../src/text/names';
import type { Token } from '../src/text/tokenizer';

/** Tokens as the Chinese analyser gives them, cut at '|'; punctuation and digits are not words. */
const tokens = (text: string): Token[] => text.split('|').map((part) => ({ text: part, isWord: /\p{L}/u.test(part) }));
/** The same block `n` times. */
const times = (n: number, text: string): Token[][] => Array.from({ length: n }, () => tokens(text));
const texts = (blocks: Token[][], minCount?: number) => findNames(blocks, minCount).map((name) => name.text);

describe('findNames', () => {
  it('joins a surname and the two single characters after it', () => {
    expect(findNames(times(5, '骆|闻|舟|说|。'))).toEqual([{ text: '骆闻舟', count: 5, sample: '骆闻舟说。' }]);
  });

  it('keeps two characters when no third follows them often enough', () => {
    const blocks = [...times(5, '费|渡|，|你'), ...times(1, '费|渡|看|了'), ...times(1, '费|渡|笑|了')];
    expect(findNames(blocks).map(({ text, count }) => [text, count])).toEqual([['费渡', 7]]);
  });

  it('takes the third character when it is at least half as common as the two alone', () => {
    const blocks = [...times(6, '张|东|来|，'), ...times(2, '张|东|。'), ...times(2, '郎|乔|走|。'), ...times(5, '郎|乔|。')];
    expect(findNames(blocks).map(({ text, count }) => [text, count])).toEqual([
      ['郎乔', 7],
      ['张东来', 6],
    ]);
  });

  it('does not offer a name with the verb after it when the name often stands alone', () => {
    const blocks = [...times(8, '王|五|。'), ...times(5, '王|五|笑|了'), ...times(4, '王|五|看|着'), ...times(3, '王|五|道|：')];
    expect(findNames(blocks).map(({ text, count }) => [text, count])).toEqual([['王五', 20]]);
  });

  it('keeps two names that share their first two characters, which seldom stand alone', () => {
    const blocks = [...times(436, '周|怀|瑾|。'), ...times(171, '周|怀|信|说'), ...times(5, '周|怀|，')];
    expect(findNames(blocks).map(({ text, count }) => [text, count])).toEqual([
      ['周怀瑾', 436],
      ['周怀信', 171],
    ]);
  });

  it('joins a surname and one two-character dictionary word', () => {
    expect(texts(times(5, '肖|海洋|看|着'))).toEqual(['肖海洋']);
    expect(texts(times(5, '何|忠义|，'))).toEqual(['何忠义']);
  });

  it('knows two-character surnames, as one token or two', () => {
    expect(texts(times(5, '欧阳|雪|。'))).toEqual(['欧阳雪']);
    expect(texts(times(5, '欧|阳|雪|。'))).toEqual(['欧阳雪']);
  });

  it('leaves out surname characters that are mostly ordinary words', () => {
    expect(texts([...times(9, '那|辆|车'), ...times(9, '车|停|在'), ...times(9, '从|兜|里')])).toEqual([]);
  });

  it('needs a character after the surname that can begin a given name', () => {
    expect(texts([...times(9, '王|的|书'), ...times(9, '何|他|，'), ...times(9, '张|一|个')])).toEqual([]);
  });

  it('does not offer a surname with a title or kin term', () => {
    expect(texts([...times(9, '骆|队|，'), ...times(9, '费|总|。'), ...times(9, '王|老师|，'), ...times(9, '何|母|。')])).toEqual([]);
  });

  it('reads a surname character after a number or 这, 那 as a measure word', () => {
    expect(texts([...times(9, '一|张|照片'), ...times(9, '第|3|章|亨|伯')])).toEqual([]);
    expect(texts(times(5, '张|婷|？'))).toEqual(['张婷']);
  });

  it('ends a candidate at a token that is not a word', () => {
    expect(texts(times(9, '陶|，|然|。'))).toEqual([]);
  });

  it('drops place names and repeated characters', () => {
    expect(texts([...times(9, '燕|城|的'), ...times(9, '薄|薄|的')])).toEqual([]);
  });

  it('keeps only candidates seen at least minCount times, 5 by default', () => {
    expect(texts(times(4, '陶|然|。'))).toEqual([]);
    expect(texts(times(4, '陶|然|。'), 4)).toEqual(['陶然']);
  });

  it('drops a candidate found mostly inside a longer one', () => {
    // 闻 is a surname too, so 闻舟 is counted; it is never seen apart from 骆闻舟.
    expect(texts(times(6, '骆|闻|舟|。'))).toEqual(['骆闻舟']);
    expect(texts([...times(6, '骆|闻|舟|。'), ...times(6, '闻|舟|。')])).toEqual(['闻舟', '骆闻舟']);
  });

  it('sorts by count, most frequent first', () => {
    expect(texts([...times(5, '陶|然|。'), ...times(8, '郎|乔|。'), ...times(6, '肖|海洋|。')])).toEqual(['郎乔', '肖海洋', '陶然']);
  });

  it('gives about 20 characters around the first occurrence as the sample', () => {
    const block = tokens('那|天|早上|，|大家|都|在|办公室|里|等|着|，|骆|闻|舟|推门|进来|，|手里|拿|着|一|杯|咖啡|。');
    const [name] = findNames([block, ...times(4, '骆|闻|舟|。')]);
    expect(name?.sample).toBe('…在办公室里等着，骆闻舟推门进来，手里拿着…');
    expect(name?.sample.replaceAll('…', '').length).toBe(20);
  });

  it('counts block by block with NameCounter, as findNames does', () => {
    const blocks = [...times(5, '骆|闻|舟|。'), ...times(6, '费|渡|。')];
    const counter = new NameCounter();
    for (const block of blocks) counter.add(block);
    expect(counter.names()).toEqual(findNames(blocks));
  });
});
