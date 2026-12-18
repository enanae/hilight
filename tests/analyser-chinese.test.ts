// @vitest-environment node
import { TokenizerBuilder } from 'lindera-wasm-cc-cedict-nodejs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { setChineseReading, setChineseScript } from '../src/text/chinese-script';
import { chineseAnalyser, glossOf, parseHanziTable, pinyinWithToneMarks } from '../src/text/analysers/chinese';
import hanziTableText from '../src/text/analysers/hanzi-table';
import type { LinderaTokenizer } from '../src/text/analysers/lindera';

const { statSync } = await vi.importActual<{ statSync(path: string): { size: number } }>('node:fs');

const builder = new TokenizerBuilder();
builder.setDictionary('embedded://cc-cedict');
builder.setMode('normal');
const tokenizer = builder.build() as unknown as LinderaTokenizer;
const analyser = chineseAnalyser(tokenizer);
const table = parseHanziTable(hanziTableText);
const withTable = chineseAnalyser(tokenizer, table);

const words = (text: string) => analyser.tokenize(text).filter((t) => t.isWord);
const word = (character: string) => withTable.tokenize(character).find((t) => t.isWord)!;
const lines = (character: string) => word(character).gloss?.split('\n').map((line) => line.split('\t'));
const pinyins = (character: string) => lines(character)?.map(([pinyin]) => pinyin);

describe('chinese analyser', () => {
  it('keeps every sense of the entry when the gloss shows only the first few (first-page check: 被 is also "by")', () => {
    const bei = word('被');
    expect(bei.gloss?.split('\t')[1]).not.toContain('by');
    expect(bei.senses).toContain('by');
    expect(bei.senses).toContain('(indicates passive-voice clauses)');
    const yitou = words('一頭').find((t) => t.text === '一頭')!;
    expect(yitou.senses?.length).toBeGreaterThan(yitou.gloss!.split('; ').length);
    // Nothing more to give when the gloss holds every sense.
    expect(word('我').senses).toBeUndefined();
  });

  it('gives pinyin, a gloss and the traditional form to known words of two or more characters, saved in Traditional', () => {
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
      lemma: '電話',
      reading: 'diànhuà',
      gloss: 'telephone; phone call; phone number',
      lookup: '電話',
    });
  });

  it('gives single characters no reading, gloss or lookup form without the table', () => {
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

describe('single characters from the table', () => {
  it('lists every reading, commonest first, each with a gloss', () => {
    expect(pinyins('了')!.slice(0, 2)).toEqual(['le', 'liǎo']);
    expect(pinyins('着')![0]).toBe('zhe');
    expect(pinyins('着')).toEqual(expect.arrayContaining(['zhe', 'zháo', 'zhuó']));
    expect(pinyins('好')).toEqual(['hǎo', 'hào']);
    expect(pinyins('给')).toEqual(['gěi', 'jǐ']);
    for (const character of ['了', '着', '好', '给', '行', '长']) {
      for (const [, gloss] of lines(character)!) expect(gloss).toMatch(/\w/);
    }
    expect(lines('了')![0]).toEqual(['le', '(completed action marker)']);
  });

  it('puts a neutral-tone particle first, and a neutral-tone noun suffix after the toned readings', () => {
    const first = (characters: string) => [...characters].map((c) => pinyins(c)![0]).join(' ');
    expect(first('的地得了着过们吗呢吧啊么嗯')).toBe('de de de le zhe guo men ma ne ba a ma en');
    expect(first('头子边儿个家上下里面')).toBe('tóu zǐ biān r gè jiā shàng xià lǐ miàn');
  });

  it('sets the reading of a character of several readings to its commonest (Ane, 18 Dec: no pinyin on 水 and 和)', () => {
    expect(word('我')).toEqual({ text: '我', isWord: true, lemma: '我', reading: 'wǒ', gloss: 'wǒ\tI; me; my' });
    expect(word('好').reading).toBe('hǎo');
    expect(word('和').reading).toBe('hé');
    expect(word('了').reading).toBe('le');
    expect(word('水').reading).toBe('shuǐ');
    expect(word('更').reading).toBe('gèng');
  });

  it('reads a character as the word after it says: 長成 zhǎng, 種出 zhòng, 數了數 shǔ, and 長 alone cháng', () => {
    const reading = (text: string, character: string) => withTable.tokenize(text).find((t) => t.text === character)?.reading;
    expect(reading('小樹長成了大樹。', '長')).toBe('zhǎng');
    expect(reading('她種出大樹。', '種')).toBe('zhòng');
    expect(withTable.tokenize('他數了數錢。').filter((t) => t.text === '數').map((t) => t.reading)).toEqual(['shǔ', 'shǔ']);
    expect(reading('他做了一個很長的鋤柄。', '長')).toBe('cháng');
  });

  it('gives the traditional form when it is the only one', () => {
    expect(word('着').lookup).toBe('著');
    expect(word('给').lookup).toBe('給');
    expect(word('说').lookup).toBe('說');
    expect(word('好').lookup).toBeUndefined();
    expect(word('发').lookup).toBeUndefined();
    expect(word('發').lookup).toBeUndefined();
  });

  it('files traditional characters too', () => {
    expect(pinyins('著')).toEqual(expect.arrayContaining(['zhe', 'zhù']));
  });

  it('leaves words of two or more characters as they were', () => {
    expect(withTable.tokenize('电话').find((t) => t.isWord)).toEqual(words('电话')[0]);
    expect(words('电话')[0]!.gloss).toBe('telephone; phone call; phone number');
  });

  it('gives a character outside the table nothing', () => {
    const outside = '\u{2A6D6}';
    expect(table.has(outside)).toBe(false);
    for (const token of withTable.tokenize(outside).filter((t) => t.isWord)) {
      expect(token.gloss).toBeUndefined();
      expect(token.reading).toBeUndefined();
    }
    expect(chineseAnalyser(tokenizer, new Map()).tokenize('我').find((t) => t.isWord)).toEqual({ text: '我', isWord: true, lemma: '我' });
  });

  it('keeps the generated table under 1 MB', () => {
    expect(statSync('src/text/analysers/hanzi-table.ts').size).toBeLessThan(1_000_000);
    expect(table.size).toBeGreaterThan(10_000);
  });
});

describe('the script words are saved in', () => {
  afterEach(() => setChineseScript('traditional'));
  const lemmas = (text: string) => withTable.tokenize(text).filter((t) => t.isWord).map((t) => t.lemma);

  it('saves a word printed in either script under one form, Traditional as written in Taiwan', () => {
    expect(lemmas('我们打电话给他')).toEqual(['我們', '打電話', '給', '他']);
    expect(lemmas('我們打電話給他')).toEqual(['我們', '打電話', '給', '他']);
  });

  it('saves it in Simplified as written on the mainland', () => {
    setChineseScript('simplified');
    expect(lemmas('我們打電話給他')).toEqual(['我们', '打电话', '给', '他']);
    expect(lemmas('我们打电话给他')).toEqual(['我们', '打电话', '给', '他']);
  });

  it('keeps a simplified character with two traditional forms as printed', () => {
    expect(lemmas('发')).toEqual(['发']);
    setChineseScript('simplified');
    expect(lemmas('髮')).toEqual(['发']);
  });

  it('keeps the traditional form to look up, whichever script words are saved in', () => {
    setChineseScript('simplified');
    expect(withTable.tokenize('電話').find((t) => t.isWord)).toMatchObject({ lemma: '电话', reading: 'diànhuà' });
    expect(withTable.tokenize('电话').find((t) => t.isWord)!.lookup).toBe('電話');
  });
});

describe('readings', () => {
  afterEach(() => {
    setChineseScript('traditional');
    setChineseReading('pinyin');
  });
  const first = (text: string) => withTable.tokenize(text).find((t) => t.isWord)!;

  it('writes a word\'s reading in Zhuyin, or Zhuyin and pinyin, when the reader chose so', () => {
    setChineseReading('zhuyin');
    expect(first('電話').reading).toBe('ㄉㄧㄢˋ ㄏㄨㄚˋ');
    setChineseReading('both');
    expect(first('電話').reading).toBe('ㄉㄧㄢˋ ㄏㄨㄚˋ diànhuà');
  });

  it('writes each reading of a single character the same way', () => {
    setChineseReading('zhuyin');
    expect(first('我')).toMatchObject({ reading: 'ㄨㄛˇ', gloss: 'ㄨㄛˇ\tI; me; my' });
    expect(first('了').gloss!.split('\n')[0]).toBe('˙ㄌㄜ\t(completed action marker)');
  });

  it('reads a word as in Taiwan when the dictionary notes Taiwan\'s pronunciation', () => {
    expect(first('垃圾').reading).toBe('lèsè');
    setChineseScript('simplified');
    expect(first('垃圾').reading).toBe('lājī');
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
