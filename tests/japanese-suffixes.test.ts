// @vitest-environment node
// What 月, 日, 氏 and の mean depends on what stands before them: the analyser says so (measured 24 Dec 2026).
import { TokenizerBuilder } from 'lindera-wasm-ipadic-nodejs';
import { describe, expect, it } from 'vitest';
import { withPartSenses } from '../src/dictionary/korean-parts';
import { fittingSense, type SenseLine } from '../src/dictionary/sense-fit';
import { japaneseAnalyser, type LinderaTokenizer } from '../src/text/analysers/japanese';
import { japaneseWordClass } from '../src/text/analysers/japanese-word-class';

const builder = new TokenizerBuilder();
builder.setDictionary('embedded://ipadic');
builder.setMode('normal');
const analyser = japaneseAnalyser(builder.build() as unknown as LinderaTokenizer);
const wordIn = (sentence: string, word: string) => analyser.tokenize(sentence).find((token) => token.text === word);

describe('a Japanese word after a number', () => {
  it.each([
    ['2005年7月1日に始まった。', '月', 'month of the year (4月: April)'],
    ['2005年7月1日に始まった。', '日', 'day of the month; days'],
    ['ウィリアム2世が来た。', '世', 'the second, the third ... (of kings and generations)'],
  ])('%s: %s is "%s"', (sentence, word, sense) => {
    expect(wordIn(sentence, word)).toMatchObject({ gloss: sense, wordClass: 'Counter' });
  });

  it('keeps its own meaning elsewhere', () => {
    expect(wordIn('月がきれいだ。', '月')?.gloss).toBeUndefined();
  });
});

describe('a Japanese word at the end of another', () => {
  it('has the meaning it has there', () => {
    expect(wordIn('大江氏は来なかった。', '氏')).toMatchObject({ gloss: 'Mr, Ms', wordClass: 'Suffix' });
  });

  it('also as the last part of a word with no entry of its own', async () => {
    const entry = (word: string, text: string) => ({ word, definitions: [{ partOfSpeech: 'Noun', text }] }) as never;
    const [speed, law] = await withPartSenses('ja', [entry('速度', 'speed'), entry('法', 'law, rule')]);
    expect(speed!.definitions[0]!.text).toBe('speed');
    expect(law!.definitions[0]!.text).toBe('method; law');
  });
});

describe('the Japanese の', () => {
  const senses: SenseLine[] = [
    { text: "of, 's (links two nouns)", partOfSpeech: 'Particle', ownSense: true },
    { text: 'one, the one (stands for a thing)', partOfSpeech: 'Noun', ownSense: true },
  ];
  const holdsOne = { whole: 'the color of the one feather', own: ['one'], to: 'en' };

  it('is "of" where the analyser reads a particle, also when the translation holds "one"', () => {
    const particle = wordIn('羽根の色が変わる。', 'の')!;
    expect(fittingSense(senses, holdsOne, particle.wordClass)).toBe(0);
  });

  it('is "one" where it stands for a thing, in both dictionaries', () => {
    expect(fittingSense(senses, null, wordIn('赤いのが好きだ。', 'の')!.wordClass)).toBe(1);
    expect(japaneseWordClass('助詞', '準体助詞')).toBe('Noun');
  });
});
