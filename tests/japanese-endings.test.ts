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
    expect(japaneseEndingMeaning('ている')).toBe('is doing; has done (and still is)');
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

  it('reads う after a past or an adjective -かろ as a guess, and べからず as "must not"', () => {
    const nottarou = [piece('乗っ', '動詞', '自立', '乗る'), piece('たろ', '助動詞', '*', 'た'), piece('う', '助動詞', '*', 'う')];
    expect(japaneseEndings(nottarou, 1)).toEqual(['た/JA', 'だろう/JA']);
    const yokarou = [piece('よかろ', '形容詞', '自立', 'よい'), piece('う', '助動詞', '*', 'う')];
    expect(japaneseEndings(yokarou, 1)).toEqual(['だろう/JA']);
    const warau = [piece('笑う', '動詞', '自立', '笑う'), piece('べから', '助動詞', '*', 'べし'), piece('ず', '助動詞', '*', 'ぬ')];
    expect(japaneseEndings(warau, 1)).toEqual(['べからず/JA']);
    expect(japaneseEndingMeaning('べからず')).toBe('must not');
    const nomasareta = [piece('飲ま', '動詞', '自立', '飲む'), piece('さ', '動詞', '接尾', 'せる'), piece('れ', '動詞', '接尾', 'れる'), piece('た', '助動詞', '*', 'た')];
    expect(japaneseEndings(nomasareta, 1)).toEqual(['させられる/JA', 'た/JA']);
  });

  it('shows in the word panel row as 〜ending with its meaning', () => {
    expect(shownEndings('ている/JA た/JA')).toEqual([
      { text: '〜ている', meaning: 'is doing; has done (and still is)' },
      { text: '〜た', meaning: 'past' },
    ]);
  });
  it('names a compound\'s second half when it works as an ending (受けやすい, し始めた)', () => {
    const ukeyasui = [piece('受け', '動詞', '自立', '受ける'), piece('やすい', '形容詞', '非自立', 'やすい')];
    expect(japaneseEndings(ukeyasui, 1)).toEqual(['やすい/JA']);
    expect(japaneseEndingMeaning('やすい')).toBe('easy to; tends to');
    const shihajimeta = [piece('し', '動詞', '自立', 'する'), piece('始め', '動詞', '非自立', '始める'), piece('た', '助動詞', '*', 'た')];
    expect(japaneseEndings(shihajimeta, 1)).toEqual(['始める/JA', 'た/JA']);
  });

  it('reads the kanji spellings of helping verbs as their kana ones (離れて欲しくない)', () => {
    const hanaretehoshikunai = [piece('離れ', '動詞', '自立', '離れる'), piece('て', '助詞', '接続助詞', 'て'), piece('欲しく', '形容詞', '非自立', '欲しい'), piece('ない', '助動詞', '*', 'ない')];
    expect(japaneseEndings(hanaretehoshikunai, 1)).toEqual(['て欲しい/JA', 'ない/JA']);
    expect(japaneseEndingMeaning('て欲しい')).toBe('wants someone to');
  });
});
