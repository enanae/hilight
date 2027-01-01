// @vitest-environment node
import { describe, expect, it } from 'vitest';
import type { KiwiMorpheme } from '../src/text/analysers/korean-kiwi';
import { readMisreadWords } from '../src/text/analysers/korean-misreadings';

/** Morphemes as [str, tag, position, length]. */
const pieces = (...given: [string, string, number, number][]): KiwiMorpheme[] => given.map(([str, tag, position, length]) => ({ str, tag, position, length }));
const read = (text: string, morphemes: KiwiMorpheme[]) => readMisreadWords(text, morphemes).map(({ str, tag }) => `${str}/${tag}`);

describe('Korean words Kiwi reads as another one spelled alike', () => {
  it('네 before a noun is "your", and with a comma after it "yes"', () => {
    const at = (gap: number) => pieces(['네', 'IC', 0, 1], ['오렌지', 'NNG', 1 + gap, 3], ['는', 'JX', 4 + gap, 1]);
    expect(read('네 오렌지는', at(1))).toEqual(['너/NP', '의/JKG', '오렌지/NNG', '는/JX']);
    expect(read('네, 오렌지는', at(2))[0]).toBe('네/IC');
  });

  it('전 before a verb is "I", and before a noun "whole, former"', () => {
    expect(read('전 치우는', pieces(['전', 'MM', 0, 1], ['치우', 'VV', 2, 2], ['는', 'ETM', 4, 1])).slice(0, 2)).toEqual(['저/NP', 'ᆫ/JX']);
    expect(read('전 세계', pieces(['전', 'MM', 0, 1], ['세계', 'NNG', 2, 2]))[0]).toBe('전/MM');
  });

  it('저 at the start before a noun is "that"', () => {
    expect(read('저 잎사귀', pieces(['저', 'NNG', 0, 1], ['잎사귀', 'NNG', 2, 3]))[0]).toBe('저/MM');
    expect(read('김수현 저 소설', pieces(['김수현', 'NNP', 0, 3], ['저', 'NNG', 4, 1], ['소설', 'NNG', 6, 2]))[1]).toBe('저/NNG');
  });

  it('문 before 뒤 is "door"', () => {
    expect(read('문 뒤에', pieces(['물', 'VV', 0, 1], ['ᆫ', 'ETM', 0, 1], ['뒤', 'NNG', 2, 1], ['에', 'JKB', 3, 1]))[0]).toBe('문/NNG');
  });

  it('큰아빠 is one word, "uncle", and 큰 아빠 two', () => {
    expect(read('큰아빠는', pieces(['크', 'VA', 0, 1], ['ᆫ', 'ETM', 0, 1], ['아빠', 'NNG', 1, 2], ['는', 'JX', 3, 1]))).toEqual(['큰아빠/NNG', '는/JX']);
    expect(read('큰 아빠', pieces(['크', 'VA', 0, 1], ['ᆫ', 'ETM', 0, 1], ['아빠', 'NNG', 2, 2]))).toEqual(['크/VA', 'ᆫ/ETM', '아빠/NNG']);
  });

  it('들은 and 들을 written onto a noun are its plural, and written apart "heard"', () => {
    const at = (gap: number, ending: string) => pieces(['극장', 'NNG', 0, 2], ['듣', 'VV-I', 2 + gap, 1], [ending, 'ETM', 3 + gap, 1]);
    expect(read('극장들은', at(0, '은'))).toEqual(['극장/NNG', '들/XSN', '은/JX']);
    expect(read('극장들을', at(0, '을'))).toEqual(['극장/NNG', '들/XSN', '을/JKO']);
    expect(read('소식 들은', at(1, '은'))).toEqual(['극장/NNG', '듣/VV-I', '은/ETM']);
  });
});
