// @vitest-environment node
import { describe, expect, it, vi } from 'vitest';
import list from '../src/text/analysers/sudachi-files.json';
import { stringIndices, sudachiAnalyser, sudachiTokens, type SudachiPiece } from '../src/text/analysers/japanese-sudachi-words';
import { PreparedSudachi } from '../src/text/analysers/japanese-sudachi';

/** Pieces laid out one after another from 0, each [surface, part of speech, dictionary form]. */
function pieces(...specs: [string, string, string?][]): SudachiPiece[] {
  let position = 0;
  return specs.map(([surface, pos, base]) => {
    const piece = { surface, pos: [...pos.split(','), '*', '*', '*', '*', '*', '*'].slice(0, 6), base: base ?? surface, reading: '', isUnknown: false, start: position, end: position + surface.length };
    position += surface.length;
    return piece;
  });
}

const summary = (text: string, given: SudachiPiece[]) =>
  sudachiTokens(text, given)
    .filter((t) => t.isWord)
    .map((t) => [t.text, t.lemma, t.isGrammar === true]);

describe('sudachiTokens', () => {
  it('joins a verb with its auxiliaries and with a helper verb after て', () => {
    const text = '読んでしまった';
    const given = pieces(['読ん', '動詞,一般,*,*,五段-マ行,連用形-撥音便', '読む'], ['で', '助詞,接続助詞'], ['しまっ', '動詞,非自立可能,*,*,五段-ワア行,連用形-促音便', 'しまう'], ['た', '助動詞,*,*,*,助動詞-タ,終止形-一般']);
    expect(summary(text, given)).toEqual([['読んでしまった', '読む', false]]);
  });

  it('does not join a verb after て that only can be a helper (従って + 抜ける)', () => {
    const text = '従って抜ける';
    const given = pieces(['従っ', '動詞,一般,*,*,五段-ワア行,連用形-促音便', '従う'], ['て', '助詞,接続助詞'], ['抜ける', '動詞,非自立可能,*,*,下一段-カ行,終止形-一般']);
    expect(summary(text, given).map(([word]) => word)).toEqual(['従って', '抜ける']);
  });

  it('puts back together the linking words Sudachi cuts into grammar pieces', () => {
    expect(summary('だから、', pieces(['だ', '助動詞'], ['から', '助詞,接続助詞'], ['、', '補助記号,読点']))).toEqual([['だから', 'だから', false]]);
    expect(summary('おばさんは', pieces(['おば', '名詞,普通名詞,一般'], ['さん', '接尾辞,名詞的,一般'], ['は', '助詞,係助詞']))).toEqual([
      ['おばさん', 'おばさん', false],
      ['は', 'は', true],
    ]);
    expect(summary('行くという', pieces(['行く', '動詞,非自立可能,*,*,五段-カ行,終止形-一般'], ['と', '助詞,格助詞'], ['いう', '動詞,一般,*,*,五段-ワア行,連体形-一般']))).toEqual([
      ['行く', '行く', false],
      ['という', 'という', true],
    ]);
  });

  it('joins a conjunction only at the start of a clause', () => {
    // 事だから: "because it is a matter", the copula and a particle.
    expect(summary('事だから', pieces(['事', '名詞,普通名詞,一般'], ['だ', '助動詞'], ['から', '助詞,接続助詞'])).map(([word]) => word)).toEqual(['事', 'だ', 'から']);
  });

  it('makes a number and its counter one word, though Sudachi marks the number unknown', () => {
    const given = pieces(['一', '名詞,数詞'], ['つ', '接尾辞,名詞的,助数詞'], ['の', '助詞,格助詞']);
    given[0]!.isUnknown = true;
    expect(summary('一つの', given)).toEqual([
      ['一つ', '一つ', false],
      ['の', 'の', true],
    ]);
  });

  it('ends a word before a reading printed in brackets that Sudachi took into it', () => {
    const tokens = sudachiTokens('干魚（ほしうお）だ', [
      { surface: '干魚（ほしうお）', pos: ['名詞', '普通名詞', '一般', '*', '*', '*'], base: '干魚', reading: '', isUnknown: false, start: 0, end: 8 },
      { surface: 'だ', pos: ['助動詞', '*', '*', '*', '助動詞-ダ', '終止形-一般'], base: 'だ', reading: '', isUnknown: false, start: 8, end: 9 },
    ]);
    expect(tokens.map((t) => [t.text, t.isWord])).toEqual([
      ['干魚', true],
      ['（ほしうお）', false],
      ['だ', true],
    ]);
  });
});

describe('PreparedSudachi', () => {
  it('answers a text not split yet with the words seen before, then asks Sudachi', async () => {
    const analyse = vi.fn(async (texts: string[]) => texts.map((text) => (text === '猫が好き' ? pieces(['猫', '名詞,普通名詞,一般'], ['が', '助詞,格助詞'], ['好き', '形状詞,一般']) : [])));
    const sudachi = new PreparedSudachi({ analyse }, () => {});
    await sudachi.prepare(['猫が好き']);
    expect(sudachi.tokenize('猫が好き').map((t) => t.text)).toEqual(['猫', 'が', '好き']);
    const early = sudachi.tokenize('猫。');
    expect(early[0]).toMatchObject({ text: '猫', isWord: true, lemma: '猫' });
    expect(early.map((t) => t.text).join('')).toBe('猫。');
  });
});

const { existsSync, readFileSync } = await vi.importActual<{ existsSync(path: string): boolean; readFileSync(path: string): Uint8Array }>('node:fs');
const { gunzipSync } = await vi.importActual<{ gunzipSync(bytes: Uint8Array): Uint8Array }>('node:zlib');
const DICTIONARY = `public/sudachi/${list.version}/system-dic-gzip.bin`;

// Needs the dictionary in public/ (npm run sudachi-files), as the deploy workflow puts it there before testing.
// The body runs while tests are collected even when skipped, so the dictionary is read only where it is there: without
// it, the whole file failed to load (17 Dec 2026, a cloud checkout without npm run sudachi-files).
const hasDictionary = existsSync(DICTIONARY);
describe.skipIf(!hasDictionary)('the Sudachi analyser itself', async () => {
  const { SudachiStateless, TokenizeMode } = await import('sudachi-wasm333');
  const tokenizer = new SudachiStateless();
  if (hasDictionary) tokenizer.initialize_from_bytes(gunzipSync(readFileSync(DICTIONARY)));
  const analyser = sudachiAnalyser({
    pieces(text) {
      const indexOf = stringIndices(text);
      return tokenizer.tokenize_raw(text, TokenizeMode.B).map((m) => ({ surface: m.surface, pos: m.poses, base: m.dictionary_form, reading: m.reading_form, isUnknown: m.oov, start: indexOf(m.begin), end: indexOf(m.end) }));
    },
  });
  const words = (text: string) =>
    analyser
      .tokenize(text)
      .filter((t) => t.isWord)
      .map((t) => [t.text, t.lemma]);

  it('keeps inflected verbs and adjectives together under their dictionary form', () => {
    const cases: [string, string][] = [
      ['言い聞かせた', '言い聞かせる'],
      ['開けなかった', '開ける'],
      ['開けている', '開ける'],
      ['行けば', '行く'],
      ['食べたくなかった', '食べる'],
      ['高かった', '高い'],
      ['読んでしまった', '読む'],
      ['短すぎた', '短い'],
      ['振りかえった', '振りかえる'],
      ['見なおしていた', '見なおす'],
    ];
    for (const [text, lemma] of cases) expect(words(`${text}。`)).toEqual([[text, lemma]]);
  });

  it('reads the words IPADIC got wrong in the starter books', () => {
    expect(words('かれは自分の家を出て')[0]).toEqual(['かれ', 'かれ']);
    expect(words('お父さんとはなして')).toContainEqual(['はなして', 'はなす']);
    expect(words('アナンシはこう思った')[0]).toEqual(['アナンシ', 'アナンシ']);
    expect(words('運転手さんが')[0]).toEqual(['運転手', '運転手']);
  });

  it('keeps the linking words whole', () => {
    expect(words('だから、こう決めた')[0]).toEqual(['だから', 'だから']);
    expect(words('。けれども、近くまで')[0]).toEqual(['けれども', 'けれども']);
    expect(words('シンベグィレのおばさんは').map(([word]) => word)).toContain('おばさん');
  });

  it('covers the text exactly', () => {
    for (const text of ['彼は 目を覚ました。　😀 Hello world', '干魚（ほしうお）だと云って', '𠮷野家で食べた', '']) {
      expect(analyser.tokenize(text).map((t) => t.text).join('')).toBe(text);
    }
  });
});
