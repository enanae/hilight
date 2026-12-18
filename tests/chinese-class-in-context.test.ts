/**
 * A Chinese grammar character read two ways gets the class its sentence uses, without waiting for a translation (break
 * test, 18 Dec 2026: Practice asked 得 in 我們得趕緊想法子 as the particle, when it is "must"). Sentences from Lu Xun's
 * 吶喊 and 彷徨, never used for a check before.
 */
import { describe, expect, it } from 'vitest';
import { entryFittingSentence } from '../src/app/sentence-help';
import { chineseClassInContext } from '../src/text/chinese-class-in-context';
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
});
