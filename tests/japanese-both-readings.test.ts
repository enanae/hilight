// @vitest-environment node
import { afterEach, describe, expect, it } from 'vitest';
import { otherReadingOf, readAsShownBefore, type MarkedWith } from '../src/text/analysers/japanese-both-readings';
import { asRead } from '../src/text/analysers/kept-splits';
import { readBesideOtherPack, readByMarkedWords } from '../src/text/analysers/japanese-marked-words';
import { setAnalyser, tokenize, type Token } from '../src/text/tokenizer';

const word = (text: string, lemma = text): Token => ({ text, isWord: true, lemma });
const gap = (text: string): Token => ({ text, isWord: false });
const ipadic = (...words: string[]): MarkedWith => ({ pack: 'ipadic', words: new Set(words) });
const sudachi = (...words: string[]): MarkedWith => ({ pack: 'sudachi', words: new Set(words) });
const shown = (tokens: readonly Token[]) => tokens.map((t) => (t.isWord ? `${t.text}=${t.lemma}` : t.text));

/** 遊びに行く。 as two packs read it: the noun, or a form of the verb. */
const NOUN = [word('遊び'), word('に'), word('行く'), gap('。')];
const VERB = [word('遊び', '遊ぶ'), word('に'), word('行く'), gap('。')];
const same = (tokens: readonly Token[]) => [...tokens];

describe('a book read with both Japanese packs', () => {
  it('shows the reading in which the reader marked a word, whichever pack is in use', () => {
    expect(shown(readAsShownBefore(VERB, NOUN, 'sudachi', [ipadic('遊び')], same))[0]).toBe('遊び=遊び');
    expect(shown(readAsShownBefore(NOUN, VERB, 'ipadic', [ipadic('遊び')], same))[0]).toBe('遊び=遊び');
  });

  it('is read as the pack in use reads it where neither has a marked word', () => {
    expect(readAsShownBefore(VERB, NOUN, 'sudachi', [ipadic('神様')], same)).toEqual(VERB);
  });

  it('goes on showing the word marked first when the other reading is marked later', () => {
    const marked = [ipadic('遊び'), sudachi('遊ぶ')];
    expect(shown(readAsShownBefore(NOUN, VERB, 'ipadic', marked, same))[0]).toBe('遊び=遊び');
    expect(shown(readAsShownBefore(VERB, NOUN, 'sudachi', marked, same))[0]).toBe('遊び=遊び');
  });

  it('shows, of two words marked with one pack, the one that pack showed there', () => {
    expect(shown(readAsShownBefore(NOUN, VERB, 'ipadic', [sudachi('遊び', '遊ぶ')], same))[0]).toBe('遊び=遊ぶ');
  });

  it('takes a place over whole where the packs cut it otherwise, and leaves its neighbours', () => {
    const cut = [word('引取り'), word('手'), word('が'), word('来る')];
    const whole = [word('引取り手'), word('が'), word('来る')];
    expect(shown(readAsShownBefore(cut, whole, 'sudachi', [ipadic('引取り手')], same))).toEqual(['引取り手=引取り手', 'が=が', '来る=来る']);
    expect(shown(readAsShownBefore(whole, cut, 'ipadic', [sudachi('手')], same))).toEqual(['引取り=引取り', '手=手', 'が=が', '来る=来る']);
  });

  it("keeps the page's own spaces, and reads a text that is not the same by the other rules", () => {
    const spaced = [gap('\n  '), word('遊び', '遊ぶ'), gap('\n'), word('に')];
    expect(shown(readAsShownBefore(spaced, [word('遊び'), gap(' '), word('に')], 'sudachi', [ipadic('遊び')], same))).toEqual(['\n  ', '遊び=遊び', '\n', 'に=に']);
    const emoticon = [word('　m'), word('m')];
    expect(shown(readAsShownBefore(emoticon, [word('mm')], 'sudachi', [ipadic('mm')], same))).toEqual(['　m=　m', 'm=m']);
    expect(readAsShownBefore(VERB, [word('神様')], 'sudachi', [ipadic('神様')], same)).toEqual(VERB);
  });

  it('keeps a word put together by the other rules when a part of it is marked later', () => {
    const cut = [word('それ'), word('に')];
    const marked = [ipadic('それに'), sudachi('それ')];
    const join = (tokens: readonly Token[], words: ReadonlySet<string>) => (words.has('それに') && tokens.length === 2 ? [word('それに')] : [...tokens]);
    expect(shown(readAsShownBefore(cut, cut, 'ipadic', marked, join))).toEqual(['それに=それに']);
  });

  it('says of each other stretch whether a word stands before it', () => {
    const stretches: [string, boolean][] = [];
    readAsShownBefore([word('雨'), ...VERB], [word('雨'), ...NOUN], 'sudachi', [ipadic('遊び')], (tokens, words, followsWord) => {
      if (words.size > 0) stretches.push([tokens.map((t) => t.text).join(''), followsWord]);
      return [...tokens];
    });
    expect(stretches).toEqual([['雨', false], ['に行く。', true]]);
  });
});

describe("the other pack's reading of the book", () => {
  const parts = [
    { texts: ['雨だ。遊びに行く。'], pieces: [['雨', 'だ', '。', '遊び', 'に', '行く', '。']] },
    { texts: ['遊ぶ'], pieces: [['遊ぶ']], forms: true as const },
  ];
  const reading = otherReadingOf<string>(parts.map(asRead), (_text, pieces) => pieces.map((text) => (text === '。' ? gap(text) : word(text))))!;

  it('has its paragraphs and their sentences, and no dictionary forms', () => {
    expect(reading(' 雨だ。遊びに行く。\n')).toHaveLength(7);
    expect(shown(reading('遊びに行く。')!)).toEqual(['遊び=遊び', 'に=に', '行く=行く', '。']);
    expect(reading('遊ぶ')).toBeUndefined();
  });

  it('is none where nothing was kept', () => {
    expect(otherReadingOf<string>([], () => [])).toBeNull();
  });
});

describe('Japanese text', () => {
  afterEach(() => {
    readByMarkedWords([], 'ipadic');
    readBesideOtherPack(null, 'ipadic-1');
    setAnalyser('ja', null);
  });

  it('is read beside what the other pack made of it', () => {
    setAnalyser('ja', { tokenize: () => VERB });
    readByMarkedWords([ipadic('遊び')], 'sudachi');
    expect(tokenize('遊びに行く。', 'ja')[0]!.lemma).toBe('遊ぶ');
    readBesideOtherPack(() => NOUN, 'ipadic-1');
    expect(tokenize('遊びに行く。', 'ja')[0]!.lemma).toBe('遊び');
  });
});
