// @vitest-environment node
import { TokenizerBuilder } from 'lindera-wasm-cc-cedict-nodejs';
import { describe, expect, it } from 'vitest';
import { chineseAnalyser, glossOf, pinyinWithToneMarks } from '../src/text/analysers/chinese';
import type { LinderaTokenizer } from '../src/text/analysers/lindera';

const builder = new TokenizerBuilder();
builder.setDictionary('embedded://cc-cedict');
builder.setMode('normal');
const analyser = chineseAnalyser(builder.build() as unknown as LinderaTokenizer);

const words = (text: string) => analyser.tokenize(text).filter((t) => t.isWord);

describe('chinese analyser', () => {
  it('gives pinyin, a gloss and the traditional form to known words of two or more characters', () => {
    const text = '他给我打了一个电话。';
    const tokens = analyser.tokenize(text);
    expect(tokens.map((t) => t.text).join('')).toBe(text);
    expect(tokens.map((t) => [t.text, t.isWord])).toEqual([
      ['他', true],
      ['给', true],
      ['我', true],
      ['打', true],
      ['了', true],
      ['一', true],
      ['个', true],
      ['电话', true],
      ['。', false],
    ]);
    expect(words(text).at(-1)).toEqual({
      text: '电话',
      isWord: true,
      lemma: '电话',
      reading: 'diànhuà',
      gloss: 'telephone; phone call; phone number',
      lookup: '電話',
    });
  });

  it('gives single characters no reading, gloss or lookup form', () => {
    for (const token of words('他给我打了一个电话。').slice(0, -1)) {
      expect(token).toEqual({ text: token.text, isWord: true, lemma: token.text });
    }
  });

  it('keeps traditional text as printed, with no lookup form', () => {
    const text = '我們在圖書館學習中文。';
    const tokens = analyser.tokenize(text);
    expect(tokens.map((t) => t.text).join('')).toBe(text);
    expect(words(text).map((t) => [t.text, t.lemma, t.reading, t.gloss, t.lookup])).toEqual([
      ['我們', '我們', 'wǒmen', 'we; us; ourselves; our', undefined],
      ['在', '在', undefined, undefined, undefined],
      ['圖書館', '圖書館', 'túshūguǎn', 'library', undefined],
      ['學習', '學習', 'xuéxí', 'to learn; to study', undefined],
      ['中文', '中文', 'Zhōngwén', 'Chinese language', undefined],
    ]);
    expect(tokens.at(-1)).toEqual({ text: '。', isWord: false });
  });

  it('makes each Latin word a word, and digits, spaces and punctuation not', () => {
    const text = '他说Hello World和iPhone 15很好。';
    const tokens = analyser.tokenize(text);
    expect(tokens.map((t) => t.text).join('')).toBe(text);
    expect(tokens.filter((t) => !t.isWord).map((t) => t.text)).toEqual([' ', ' ', '15', '。']);
    expect(words(text).map((t) => [t.text, t.lemma])).toContainEqual(['Hello', 'hello']);
    expect(words(text).map((t) => t.text)).toContain('iPhone');
  });
});

describe('pinyinWithToneMarks', () => {
  it('places the tone mark by the standard rule', () => {
    expect(pinyinWithToneMarks('zhuang1')).toBe('zhuāng');
    expect(pinyinWithToneMarks('xiong2')).toBe('xióng');
    expect(pinyinWithToneMarks('shui3')).toBe('shuǐ');
    expect(pinyinWithToneMarks('liu2')).toBe('liú');
    expect(pinyinWithToneMarks('gou3')).toBe('gǒu');
    expect(pinyinWithToneMarks('xue2')).toBe('xué');
  });

  it('writes u: and v as ü', () => {
    expect(pinyinWithToneMarks('lu:4')).toBe('lǜ');
    expect(pinyinWithToneMarks('lv4')).toBe('lǜ');
    expect(pinyinWithToneMarks('nu:3')).toBe('nǚ');
    expect(pinyinWithToneMarks('lu:e4')).toBe('lüè');
  });

  it('leaves the neutral tone unmarked and joins syllables', () => {
    expect(pinyinWithToneMarks('wo3 men5')).toBe('wǒmen');
    expect(pinyinWithToneMarks('er2')).toBe('ér');
    expect(pinyinWithToneMarks('nu:3 er2')).toBe("nǚ'ér");
    expect(pinyinWithToneMarks('Xi1 an1')).toBe("Xī'ān");
  });

  it('keeps capitals', () => {
    expect(pinyinWithToneMarks('Zhong1 wen2')).toBe('Zhōngwén');
    expect(pinyinWithToneMarks('A1 ge1')).toBe('Āgē');
  });
});

describe('glossOf', () => {
  it('drops classifiers, converts bracketed pinyin and caps the senses', () => {
    expect(glossOf(['telephone/CL:部[bu4]/phone call/CL:通[tong1]/phone number/'])).toBe('telephone; phone call; phone number');
    expect(glossOf(['library/CL:家[jia1]', '個|个[ge4]/'])).toBe('library');
    expect(glossOf(['variant of 說|说[shuo1]/'])).toBe('variant of 說|说[shuō]');
    expect(glossOf(['a/b/c/d/e/f/'])).toBe('a; b; c; d');
    expect(glossOf([`${'x'.repeat(100)}/${'y'.repeat(30)}/`])).toBe('x'.repeat(100));
    expect(glossOf(['CL:個|个[ge4]/'])).toBeUndefined();
  });
});
