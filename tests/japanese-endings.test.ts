// @vitest-environment node
// What a Japanese word's endings add (17 Dec: the panel showed 寝る "to sleep" for 寝ている and nothing for -ている).
import { describe, expect, it } from 'vitest';
import { japaneseEndingMeaning, japaneseEndings } from '../src/text/analysers/japanese-endings';
import { shownEndings } from '../src/text/analysers/korean-endings';
import type { LinderaPiece } from '../src/text/analysers/lindera';

/** An IPADIC piece: part of speech, its kind, and the dictionary form. */
const piece = (surface: string, pos: string, sub: string, base: string): LinderaPiece => ({
  surface,
  details: [pos, sub, '*', '*', '*', '*', base],
  byte_start: 0,
  byte_end: 0,
  is_unknown: false,
});

describe('Japanese endings', () => {
  it('groups a -て form with its helping verb, and names each ending', () => {
    const neteiru = [piece('寝', '動詞', '自立', '寝る'), piece('て', '助詞', '接続助詞', 'て'), piece('いる', '動詞', '非自立', 'いる')];
    expect(japaneseEndings(neteiru, 1)).toEqual(['ている/JA']);
    expect(japaneseEndingMeaning('ている')).toBe('is doing; has done (and so is)');
    const yondeageyou = [piece('読ん', '動詞', '自立', '読む'), piece('で', '助詞', '接続助詞', 'で'), piece('あげよ', '動詞', '非自立', 'あげる'), piece('う', '助動詞', '*', 'う')];
    expect(japaneseEndings(yondeageyou, 1)).toEqual(['であげる/JA', 'よう/JA']);
    expect(japaneseEndingMeaning('であげる')).toBe('does for someone');
  });

  it('says the polite past "not" once, and だろう as a guess', () => {
    const wakarimasendeshita = [piece('わかり', '動詞', '自立', 'わかる'), piece('ませ', '助動詞', '*', 'ます'), piece('ん', '助動詞', '*', 'ん'), piece('でし', '助動詞', '*', 'です'), piece('た', '助動詞', '*', 'た')];
    expect(japaneseEndings(wakarimasendeshita, 1)).toEqual(['ます/JA', 'ん/JA', 'た/JA']);
    const irudarou = [piece('いる', '動詞', '自立', 'いる'), piece('だろ', '助動詞', '*', 'だ'), piece('う', '助動詞', '*', 'う')];
    expect(japaneseEndings(irudarou, 1)).toEqual(['だろう/JA']);
  });

  it('shows in the word panel row as 〜ending with its meaning', () => {
    expect(shownEndings('ている/JA た/JA')).toEqual([
      { text: '〜ている', meaning: 'is doing; has done (and so is)' },
      { text: '〜た', meaning: 'past' },
    ]);
  });
});
