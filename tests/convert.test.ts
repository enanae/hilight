// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { setAnalyser, type Token } from '../src/text/tokenizer';
import type { WordLevel } from '../src/types';
import { conversionEntries, planConversion } from '../src/vocab/convert';

/** A stand-in analyser: the listed texts split as given, anything else is one word without a dictionary form. */
const SPLITS: Record<string, Token[]> = {
  開け: [{ text: '開け', isWord: true, lemma: '開ける' }],
  開けた: [{ text: '開けた', isWord: true, lemma: '開ける' }],
  言い聞かせた走る: [
    { text: '言い聞かせた', isWord: true, lemma: '言い聞かせる' },
    { text: '走る', isWord: true, lemma: '走る' },
  ],
  '、': [{ text: '、', isWord: false }],
};

beforeEach(() => setAnalyser('ja', { tokenize: (text) => SPLITS[text] ?? [{ text, isWord: true }] }));
afterEach(() => setAnalyser('ja', null));

function convert(saved: WordLevel[]): WordLevel[] {
  return conversionEntries(planConversion(saved, 'ja'), saved);
}

describe('planConversion', () => {
  it('moves a word that comes out as one word with another key', () => {
    const saved: WordLevel[] = [{ word: '開け', level: 1 }];
    expect(planConversion(saved, 'ja')).toEqual([{ from: saved[0], to: '開ける' }]);
    expect(convert(saved)).toEqual([
      { word: '開け', level: 0 },
      { word: '開ける', level: 1 },
    ]);
  });

  it('leaves a word that splits into several words, into none, or keeps its key', () => {
    const saved: WordLevel[] = [
      { word: '言い聞かせた走る', level: 1 },
      { word: '、', level: 2 },
      { word: '猫', level: 2 },
    ];
    expect(planConversion(saved, 'ja')).toEqual([]);
  });

  it('keeps the higher level when two saved words move to the same key', () => {
    expect(
      convert([
        { word: '開けた', level: 2 },
        { word: '開け', level: 1 },
      ]),
    ).toEqual([
      { word: '開けた', level: 0 },
      { word: '開け', level: 0 },
      { word: '開ける', level: 2 },
    ]);
  });

  it('keeps the higher level when the key is already saved', () => {
    expect(
      convert([
        { word: '開け', level: 1 },
        { word: '開ける', level: 2 },
      ]),
    ).toEqual([{ word: '開け', level: 0 }]);
    expect(
      convert([
        { word: '開け', level: 2 },
        { word: '開ける', level: 1 },
      ]),
    ).toEqual([
      { word: '開け', level: 0 },
      { word: '開ける', level: 2 },
    ]);
  });

  it('moves nothing without an analyser', () => {
    setAnalyser('ja', null);
    expect(planConversion([{ word: '開け', level: 1 }], 'ja')).toEqual([]);
  });
});
