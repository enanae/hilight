// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { koreanDictionaryLemma, koreanHead, koreanWordClass, type Morpheme } from '../src/text/analysers/korean-lemma';

/** Morphemes written as "만나/VV 았/EP 다/EF". */
const read = (written: string): Morpheme[] =>
  written.split(' ').map((part) => {
    const [surface = '', tag = ''] = part.split('/');
    return { surface, tag };
  });

const lemmaOf = (written: string) => koreanDictionaryLemma(read(written));

describe('Korean dictionary form', () => {
  it('gives a verb or adjective stem 다', () => {
    expect(lemmaOf('만나/VV 았/EP 다/EF')).toBe('만나다');
    expect(lemmaOf('싶/VX 어요/EF')).toBe('싶다');
  });

  it('keeps a noun as it is, without its particles or the copula', () => {
    expect(lemmaOf('해리/NNP 는/JX')).toBe('해리');
    expect(lemmaOf('학생/NNG 이/VCP 다/EF')).toBe('학생');
  });

  it('keeps a noun-forming suffix on the noun, but not a productive one such as the plural', () => {
    expect(lemmaOf('선생/NNG 님/XSN 들/XSN 은/JX')).toBe('선생님');
    expect(lemmaOf('하나/NR 씩/XSN')).toBe('하나');
    expect(lemmaOf('철수/NNP 네/XSN 에/JKB')).toBe('철수');
  });

  it('reads a noun with 하 or 되 as one verb', () => {
    expect(lemmaOf('공부/NNG 하/XSV 었/EP 다/EF')).toBe('공부하다');
    expect(lemmaOf('깨끗/XR 하/XSA ᆫ/ETM')).toBe('깨끗하다');
  });

  it('keeps a prefix on what follows and passes over endings and digits before the word', () => {
    expect(lemmaOf('맨/XPN 손/NNG 으로/JKB')).toBe('맨손');
    expect(lemmaOf('2024/SN 년/NNB 에/JKB')).toBe('년');
  });

  it('takes a headword the dictionary lists whole, even one that starts at a passed-over piece', () => {
    expect(lemmaOf('듯/EC 싶/VX 은/ETM')).toBe('듯싶다');
  });
});

describe('Korean word class', () => {
  it('names the class of the word the morphemes make', () => {
    expect(koreanWordClass(read('공부/NNG 하/XSV 었/EP 다/EF'))).toBe('Verb');
    expect(koreanWordClass(read('이/MM'))).toBe('Determiner');
    expect(koreanWordClass(read('은/JX'))).toBe('Particle');
  });

  it('calls a proper noun a proper noun, so that the panel does not cut a name into word parts', () => {
    expect(koreanWordClass(read('장동건/NNP 은/JX'))).toBe('Proper noun');
    expect(koreanWordClass(read('동국대학교/NNP'))).toBe('Proper noun');
    expect(koreanWordClass(read('학교/NNG 에/JKB'))).toBe('Noun');
  });
});

describe('Korean head noun', () => {
  it('is the noun under a noun-forming suffix, and nothing for a word without one', () => {
    expect(koreanHead(read('해/NNG 님/XSN'))).toBe('해');
    expect(koreanHead(read('학교/NNG 에/JKB'))).toBeUndefined();
  });
});
