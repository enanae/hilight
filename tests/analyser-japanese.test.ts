// @vitest-environment node
import { TokenizerBuilder } from 'lindera-wasm-ipadic-nodejs';
import { describe, expect, it } from 'vitest';
import { japaneseAnalyser, japaneseTokens, type LinderaTokenizer } from '../src/text/analysers/japanese';
import type { Token } from '../src/text/tokenizer';

const builder = new TokenizerBuilder();
builder.setDictionary('embedded://ipadic');
builder.setMode('normal');
const analyser = japaneseAnalyser(builder.build() as unknown as LinderaTokenizer);

const words = (text: string) => analyser.tokenize(text).filter((t) => t.isWord);
const summary = (text: string) => words(text).map((t) => [t.text, t.lemma]);

describe('japanese analyser', () => {
  it('keeps the sentences from the book together as words', () => {
    expect(summary('ハリーはきっぱりと自分に言い聞かせた。')).toEqual([
      ['ハリー', 'ハリー'],
      ['は', 'は'],
      ['きっぱり', 'きっぱり'],
      ['と', 'と'],
      ['自分', '自分'],
      ['に', 'に'],
      ['言い聞かせた', '言い聞かせる'],
    ]);
    expect(summary('それでもまだ目を開けなかった。')).toEqual([
      ['それでも', 'それでも'],
      ['まだ', 'まだ'],
      ['目', '目'],
      ['を', 'を'],
      ['開けなかった', '開ける'],
    ]);
  });

  it('joins a verb or adjective with what inflects it', () => {
    const cases: [string, string][] = [
      ['覚ました', '覚ます'],
      ['開けている', '開ける'],
      ['行って', '行く'],
      ['行けば', '行く'],
      ['食べたくなかった', '食べる'],
      ['高かった', '高い'],
      ['読んでしまった', '読む'],
      ['聞かせてくれなかった', '聞く'],
    ];
    // In 彼は行って, IPADIC reads 行って as a form of 行う, so each form stands alone.
    for (const [text, lemma] of cases) expect(summary(`${text}。`)).toEqual([[text, lemma]]);
  });

  it('starts a new word at a second dependent verb', () => {
    expect(summary('持って行ってあげてしまいたくなかった')).toEqual([
      ['持って行って', '持つ'],
      ['あげてしまいたくなかった', 'あげる'],
    ]);
  });

  it('does not join a noun with する, a verb with が, or a noun with the copula', () => {
    expect(summary('勉強して')).toEqual([['勉強', '勉強'], ['して', 'する']]);
    expect(summary('覚ましたが')).toEqual([['覚ました', '覚ます'], ['が', 'が']]);
    expect(summary('学生だった')).toEqual([['学生', '学生'], ['だった', 'だ']]);
  });

  it('gives readings in hiragana, left out when they repeat the text', () => {
    const [harry, wa, , , self, , told] = words('ハリーはきっぱりと自分に言い聞かせた');
    expect(harry?.reading).toBe('はりー');
    expect(wa?.reading).toBeUndefined();
    expect(self?.reading).toBe('じぶん');
    expect(told?.reading).toBe('いいきかせた');
  });

  it('makes symbols, punctuation, spaces and digits non-words', () => {
    const tokens = analyser.tokenize('「大丈夫？」と１２３個、　々');
    expect(tokens.filter((t) => t.isWord).map((t) => t.text)).toEqual(['大丈夫', 'と', '個']);
  });

  it('keeps words the dictionary does not know, without a reading', () => {
    const [hogwarts] = words('ホグワーツ');
    expect(hogwarts).toEqual({ text: 'ホグワーツ', isWord: true, lemma: 'ホグワーツ' });
    expect(summary('Hello world')).toEqual([['Hello', 'hello'], ['world', 'world']]);
    expect(summary('𠮷野家')[0]).toEqual(['𠮷', '𠮷']);
  });

  it('covers the text exactly', () => {
    const inputs = [
      '彼は 目を覚ました。　😀 Hello world\n行って、高かった。',
      '  前後に空白  ',
      '𠮷野家で👨‍👩‍👧食べた\r\n\tAnd then, 終わり。',
      '',
      'café naïve 東京',
    ];
    for (const text of inputs) expect(analyser.tokenize(text).map((t) => t.text).join('')).toBe(text);
  });

  it('handles a long text quickly', () => {
    const sentence = 'ハリーはきっぱりと自分に言い聞かせた。それでもまだ目を開けなかった。 ';
    const text = sentence.repeat(Math.ceil(20000 / sentence.length));
    const started = performance.now();
    const tokens = analyser.tokenize(text);
    const elapsed = performance.now() - started;
    expect(tokens.map((t) => t.text).join('')).toBe(text);
    expect(elapsed).toBeLessThan(500);
  });
});

describe('japaneseTokens', () => {
  const piece = (surface: string, byteStart: number, details: string[], isUnknown = false) => ({
    surface,
    details,
    byte_start: byteStart,
    byte_end: byteStart + new TextEncoder().encode(surface).length,
    is_unknown: isUnknown,
  });

  it('fills the gaps lindera leaves and skips pieces that do not fit the text', () => {
    const text = 'a 😀b';
    const tokens: Token[] = japaneseTokens(text, [
      piece('a', 0, ['名詞'], true),
      piece('b', 6, ['名詞'], true),
      piece('b', 6, ['名詞'], true),
    ]);
    expect(tokens).toEqual([
      { text: 'a', isWord: true, lemma: 'a' },
      { text: ' 😀', isWord: false },
      { text: 'b', isWord: true, lemma: 'b' },
    ]);
  });

  it('uses the surface as the lemma when the dictionary form is *', () => {
    const [token] = japaneseTokens('ABC', [piece('ABC', 0, ['名詞', '一般', '*', '*', '*', '*', '*', '*'])]);
    expect(token).toEqual({ text: 'ABC', isWord: true, lemma: 'abc' });
  });
});
