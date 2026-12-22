// @vitest-environment node
import { afterEach, describe, expect, it } from 'vitest';
import { readAsMarked, readByMarkedWords } from '../src/text/analysers/japanese-marked-words';
import { sudachiTokens } from '../src/text/analysers/japanese-sudachi-words';
import { setAnalyser, tokenize, type Token } from '../src/text/tokenizer';

/** Words as a pack gives them: the printed text, its dictionary form when it is another, and "grammar" for a particle or auxiliary. */
const word = (text: string, lemma = text, grammar?: 'grammar'): Token => ({ text, isWord: true, lemma, ...(grammar && { isGrammar: true as const }) });
const gap = (text: string): Token => ({ text, isWord: false });
const read = (tokens: Token[], ...saved: string[]) => readAsMarked(tokens, new Set(saved)).map((t) => (t.isWord ? `${t.text}=${t.lemma}` : t.text));

afterEach(() => {
  readByMarkedWords([], 'ipadic');
  setAnalyser('ja', null);
});

describe('a word marked with one Japanese pack, read with the other', () => {
  it('is put together again where the other pack cuts it', () => {
    expect(read([word('神'), word('様'), word('は', 'は', 'grammar')], '神様')).toEqual(['神様=神様', 'は=は']);
  });

  it('is found in every form of its last part', () => {
    expect(read([word('気'), word('が', 'が', 'grammar'), word('付いた', '付く')], '気が付く')).toEqual(['気が付いた=気が付く']);
  });

  it('keeps the readings of its parts, and names them to be looked up', () => {
    const [joined] = readAsMarked([{ ...word('神'), reading: 'かみ' }, { ...word('様'), reading: 'さま' }], new Set(['神様']));
    expect(joined).toMatchObject({ reading: 'かみさま', parts: ['神', '様'] });
  });

  it('is joined with a particle at the start of a clause, and inside one only when it is no phrase', () => {
    const besides = [word('それ'), word('に', 'に', 'grammar')];
    expect(read(besides, 'それに')).toEqual(['それに=それに']);
    expect(read([word('私'), ...besides], 'それに')).toEqual(['私=私', 'それ=それ', 'に=に']);
    expect(read([word('雨'), word('一気'), word('に', 'に', 'grammar')], '一気に')).toEqual(['雨=雨', '一気に=一気に']);
    expect(read([word('彼'), word('何'), word('でも', 'でも', 'grammar')], '何でも')).toEqual(['彼=彼', '何=何', 'でも=でも']);
  });

  it('does not reach over a stop or a space', () => {
    expect(read([word('神'), gap('、'), word('様')], '神様')).toEqual(['神=神', '、', '様=様']);
  });

  it('keeps a dictionary form that the other pack does not have', () => {
    expect(read([word('済ませた', '済む')], '済ませる')).toEqual(['済ませた=済ませる']);
    expect(read([word('すみません', 'すむ')], 'すみません')).toEqual(['すみません=すみません']);
    expect(read([word('感じた', '感じる')], '感ずる')).toEqual(['感じた=感ずる']);
    expect(read([word('愛して', '愛す')], '愛する')).toEqual(['愛して=愛する']);
    expect(read([word('ＡＮＣ', 'anc')], 'ａｎｃ')).toEqual(['ＡＮＣ=ａｎｃ']);
  });

  it('does not take the place of another word that is only spelled alike', () => {
    // 焼き in a sentence can be a form of 焼く, 行けば one of 行く: not the noun 焼き, nor 行ける.
    expect(read([word('焼き', '焼く')], '焼き')).toEqual(['焼き=焼く']);
    expect(read([word('早く', '早い')], '早く')).toEqual(['早く=早い']);
    expect(read([word('行けば', '行く')], '行ける')).toEqual(['行けば=行く']);
    expect(read([word('いかない', 'いく')], 'いかなる')).toEqual(['いかない=いく']);
    expect(read([word('済んだ', '済む')], '済ませる')).toEqual(['済んだ=済む']);
  });

  it("does not change a word that has a level under this pack's own form", () => {
    expect(read([word('すみません', 'すむ')], 'すみません', 'すむ')).toEqual(['すみません=すむ']);
    expect(read([word('感じた', '感じる')], '感ずる', '感じる')).toEqual(['感じた=感じる']);
  });
});

describe('Japanese text', () => {
  it('is read by the saved words once they are given, and as the pack reads it before', () => {
    setAnalyser('ja', { tokenize: () => [word('神'), word('様')] });
    expect(tokenize('神様', 'ja').map((t) => t.text)).toEqual(['神', '様']);
    readByMarkedWords([{ pack: 'ipadic', words: new Set(['神様']) }], 'sudachi');
    expect(tokenize('神様', 'ja').map((t) => t.text)).toEqual(['神様']);
  });
});

describe('Sudachi', () => {
  it('gives 感じた and 感じず one dictionary form', () => {
    const piece = (surface: string, base: string) => ({ surface, pos: ['動詞', '一般', '*', '*', 'サ行変格', '未然形-一般'], base, reading: '', isUnknown: false, start: 0, end: surface.length });
    expect(sudachiTokens('感じ', [piece('感じ', '感ずる')])[0]!.lemma).toBe('感じる');
    expect(sudachiTokens('感ずる', [piece('感ずる', '感ずる')])[0]!.lemma).toBe('感ずる');
  });
});
