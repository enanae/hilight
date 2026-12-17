// @vitest-environment node
import { afterAll, describe, expect, it } from 'vitest';
import { parseWordCounts } from '../src/text/best-split';
import { setChineseWords } from '../src/text/analysers/chinese-words';
import { joinSplitWords } from '../src/text/analysers/chinese-split-words';
import type { Token } from '../src/text/tokenizer';

const VERBS = new Set(['道', '开', '拍', '看', '有', '睡', '别']);
const isVerb = (character: string) => VERBS.has(character);
const words = (...texts: string[]): Token[] => texts.map((text) => ({ text, isWord: !/^[，。 ]$/u.test(text) }));
const joined = (...texts: string[]) => joinSplitWords(words(...texts), isVerb).map((token) => token.text);

describe('two-part verbs printed apart are read as one word (17 Dec 2026)', () => {
  setChineseWords(parseWordCounts(['#total\t87000000', '道谢\t500', '开口\t2900', '拍马屁\t500', '看起来\t9000', '有人\t15000', '睡觉\t3500', '着急\t3000', '别急\t300'].join('\n')));
  afterAll(() => setChineseWords(null));

  it('joins a verb and its object with 了, 着, 过 or a measure word between', () => {
    expect(joined('他', '道', '了', '谢')).toEqual(['他', '道了谢']);
    expect(joined('开', '了', '口')).toEqual(['开了口']);
    expect(joined('拍', '了', '个', '马屁')).toEqual(['拍了个马屁']);
    expect(joined('睡', '了', '一', '觉')).toEqual(['睡了一觉']);
  });

  it('reads the joined word as the whole word', () => {
    const [word] = joinSplitWords(words('道', '了', '谢'), isVerb);
    expect(word).toMatchObject({ isWord: true, lemma: '道谢', lookup: '道谢' });
  });

  it('keeps apart what is no split verb', () => {
    // A direction after the verb: 看了起来 "began to read" is not 看起来 "seems".
    expect(joined('看', '了', '起来')).toEqual(['看', '了', '起来']);
    // 有 makes its own sense with 了 after it.
    expect(joined('有', '了', '人')).toEqual(['有', '了', '人']);
    // Nothing between: the analyser already joins what is one word.
    expect(joined('道', '谢')).toEqual(['道', '谢']);
    // Punctuation between.
    expect(joined('道', '了', '，', '谢')).toEqual(['道', '了', '，', '谢']);
    // 着急 is a word of its own after 别.
    expect(joined('别', '着', '急')).toEqual(['别', '着', '急']);
  });
});
