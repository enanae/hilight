/**
 * A Chinese grammar character read two ways gets the class its sentence uses, without waiting for a translation (break
 * test, 18 Dec 2026: Practice asked 得 in 我們得趕緊想法子 as the particle, when it is "must"). Sentences from Lu Xun's
 * 吶喊 and 彷徨, never used for a check before.
 */
import { describe, expect, it } from 'vitest';
import { entryFittingSentence } from './helpers/entry-fitting-sentence';
import { chineseClassInContext, NO_MEASURE_WORD } from '../src/text/chinese-class-in-context';
import type { DictionaryEntry } from '../src/types';

const at = (sentence: string, word: string) => {
  const i = sentence.indexOf(word);
  return chineseClassInContext(word, sentence.slice(0, i), sentence.slice(i + word.length));
};

describe('a Chinese grammar character in its sentence', () => {
  it('reads 得 as "must" after a subject or an adverb, as the particle after a verb, as "get" before 了', () => {
    expect(at('我們得趕緊想法子。', '得')).toBe('auxiliary');
    expect(at('我們總還得僱一個女工。', '得')).toBe('auxiliary');
    expect(at('你廟門要關得緊！', '得')).toBe('particle');
    expect(at('天空的鉛色來得更濃', '得')).toBe('particle');
    expect(at('他得了病。', '得')).toBe('verb');
  });

  it('reads 地 as the ground after 在 or before 上, and as the adverb maker after a describing word', () => {
    expect(at('將衣服摔在地上', '地')).toBe('noun');
    expect(at('只見豆撒得一地，', '地')).toBe('noun');
    expect(at('時紹興等地農村', '地')).toBe('noun');
    expect(at('他想著，默默地喝酒', '地')).toBe('particle');
    expect(at('低著頭，慢慢地走來', '地')).toBe('particle');
    // Ane, 18 Dec: a list of adverbs parted by 、.
    expect(at('他慢慢地、悄悄地去找東西吃', '地')).toBe('particle');
  });

  it('reads 過 before what is spent as the verb, 到 after seeing or finding as "it worked", 那 before a day as "that"', () => {
    expect(at('和奶奶一起過暑假', '過')).toBe('verb');
    expect(at('他去過日本', '過')).toBe('particle');
    expect(at('兔子沒看到你踩到我的腳了嗎？', '到')).toBe('particle');
    expect(at('他跑到河邊', '到')).toBe(NO_MEASURE_WORD);
    expect(at('離家進城的那一天', '那')).toBe('pronoun');
    expect(at('那我們走吧', '那')).toBe(NO_MEASURE_WORD);
  });

  it('reads 過 as "has done before" after a verb, and as the verb "pass" at a clause start or before its direction', () => {
    expect(at('沒有吃過人的孩子', '過')).toBe('particle');
    expect(at('過了那林，船便', '過')).toBe('verb');
    expect(at('我便過去看，果然', '過')).toBe('verb');
    expect(at('一面就轉過身去', '過')).toBe('verb');
  });

  it('puts the sense of that class first when no translation chooses', () => {
    const sense = (partOfSpeech: string, text: string) => ({ partOfSpeech, text, ownSense: true });
    const entry = { word: '得', definitions: [sense('Particle', '(links a verb to how it is done)'), sense('Verb', 'get, gain'), sense('Auxiliary', 'must, have to')] } as unknown as DictionaryEntry;
    expect(entryFittingSentence(entry, null, at('我們得趕緊想法子。', '得')).definitions[0]?.text).toBe('must, have to');
  });

  it('reads a character after a number, 這 or 整 as a measure word, and not elsewhere', () => {
    expect(at('牆上掛著一張舊照片', '張')).toBe('classifier');
    expect(at('一大張紙', '張')).toBe('classifier');
    expect(at('這隻貓', '隻')).toBe('classifier');
    expect(at('對他說', '對')).toBe(NO_MEASURE_WORD);
    expect(at('這對我來說很難', '對')).toBe(NO_MEASURE_WORD);
    expect(at('一對夫妻', '對')).toBe('classifier');
  });

  it('reads a character before 著 or 了, or after 想 or 會, as a verb', () => {
    expect(at('他帶著孩子', '帶')).toBe('verb');
    expect(at('我會帶孩子去', '帶')).toBe('verb');
    expect(at('對了，我忘了', '對')).toBe(NO_MEASURE_WORD);
    expect(at('我要了解他', '要')).toBe(NO_MEASURE_WORD);
  });

  it('reads 會, 給, 等 and 張 in everyday sentences by what follows them', () => {
    expect(at('他會說中文。', '會')).toBe('verb');
    expect(at('你會游泳嗎？', '會')).toBe('verb');
    expect(at('教堂可能會被大樓代替', '會')).toBe('auxiliary');
    expect(at('明天會下雨', '會')).toBe(NO_MEASURE_WORD);
    expect(at('給我一杯茶。', '給')).toBe('verb');
    expect(at('我給你打電話。', '給')).toBe(NO_MEASURE_WORD);
    expect(at('請等我。', '等')).toBe('verb');
    expect(at('蘋果、香蕉等水果', '等')).toBe(NO_MEASURE_WORD);
    expect(at('Boots 等商店', '等')).toBe(NO_MEASURE_WORD);
    expect(at('我們拍張照片吧', '張')).toBe('classifier');
    expect(at('張先生來了', '張')).toBe('proper noun');
    expect(at('他很累了', '累')).toBe(NO_MEASURE_WORD);
  });

  it('does not take a word between the helper and its verb for the verb', () => {
    expect(at('我想在家吃飯', '在')).toBe(NO_MEASURE_WORD);
    expect(at('他會給我打電話', '給')).toBe(NO_MEASURE_WORD);
    expect(at('音樂會上常見的曲目', '上')).toBe(NO_MEASURE_WORD);
  });

  it('reads 並 before "not" as "at all"', () => {
    expect(at('那並不是真的', '並')).toBe('adverb');
    expect(at('他來了並帶來了書', '並')).toBeUndefined();
  });

  it('reads 該 as "should" after a subject, and as "this" before a noun', () => {
    for (const text of ['她該回家了', '我該怎麼辦', '也不知道自己該怎麼辦']) expect(at(text, '該')).toBe('auxiliary');
    for (const text of ['警察正在核實該名男子的身份', '該聲明說', '歡迎訪問該國']) expect(at(text, '該')).toBe('determiner');
  });

  it('reads 總 as "always" before a verb, and as "total" before a noun', () => {
    expect(at('總有一天你會受到懲罰', '總')).toBe('adverb');
    expect(at('總降雨量為三英寸', '總')).toBe('adjective');
  });

  it('reads 上 and 下 before a week or a month as "last" and "next"', () => {
    expect(at('在上周六輸了', '上')).toBe('adjective');
    expect(at('我們下個月去', '下')).toBe('adjective');
    expect(at('在桌子上寫字', '上')).toBe(NO_MEASURE_WORD);
  });

  it('reads a character before what people are called by as a family name', () => {
    expect(at('江少，你這新車', '江')).toBe('proper noun');
    expect(at('李先生來了', '李')).toBe('proper noun');
    expect(at('江少有船', '江')).toBe(NO_MEASURE_WORD);
  });

  it('keeps a measure word from being read where no number is before it, though the translation has no word for it', () => {
    const sense = (partOfSpeech: string, text: string) => ({ partOfSpeech, text, ownSense: true });
    const entry = { word: '行', definitions: [sense('Adjective', 'all right, OK'), sense('Classifier', 'line, row')] } as unknown as DictionaryEntry;
    const translations = { whole: "It's true.", own: [], to: 'en' };
    expect(entryFittingSentence(entry, translations, at('還真行啊', '行')).definitions[0]?.text).toBe('all right, OK');
    expect(entryFittingSentence(entry, translations, at('寫了兩行', '行')).definitions[0]?.text).toBe('line, row');
  });
});
