// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { kiwiTokens, nativeNumber, type KiwiMorpheme } from '../src/text/analysers/korean-kiwi';

/** Morphemes from "str/TAG" pieces laid end to end over the text's words, in order; a stem's syllable holds its ᆫ. */
function read(text: string, ...words: string[][]): KiwiMorpheme[] {
  const out: KiwiMorpheme[] = [];
  const starts = [...text.matchAll(/\S+/gu)].map((match) => match.index);
  for (const [w, word] of words.entries()) {
    let position = starts[w]!;
    for (const piece of word) {
      const [str, tag] = piece.split('/') as [string, string];
      // A final consonant as an ending (ᆫ, ᆯ) shares the syllable before it, as Kiwi gives it.
      const jamo = str === 'ᆫ' || str === 'ᆯ';
      out.push({ str, tag, position: jamo ? position - 1 : position, length: 1 * (jamo ? 1 : str.length) });
      if (!jamo) position += str.length;
    }
  }
  return out;
}
const words = (text: string, ...pieces: string[][]) => kiwiTokens(text, read(text, ...pieces)).filter((t) => t.isWord);

describe('Korean senses picked by the words around them', () => {
  it('reads -간 after a span of time as "for (a time)", not as 가다 "to go"', () => {
    // Kiwi: 달 + 가 "go" + -ㄴ.
    const text = '한 달간 벌을';
    const month = words(text, ['한/MM'], ['달/NNB', '가/VV', 'ᆫ/ETM'], ['벌/NNG', '을/JKO'])[1]!;
    expect(month).toMatchObject({ text: '달간', lemma: '달', gloss: 'month', endings: ['간/XSN'] });
  });

  it('leaves 간 alone where it is 가다 after a particle or before more letters', () => {
    const text = '학교에 간 아이';
    expect(words(text, ['학교/NNG', '에/JKB'], ['가/VV', 'ᆫ/ETM'], ['아이/NNG'])[1]).toMatchObject({ lemma: '가다' });
  });

  it('gives a noun the sense the verb after it goes with in the learners’ dictionary', () => {
    const punish = '벌을 줄 것이다';
    expect(words(punish, ['벌/NNG', '을/JKO'], ['주/VV', 'ᆯ/ETM'], ['것/NNB', '이/VCP', '다/EF'])[0]).toMatchObject({ lemma: '벌', gloss: 'punishment; penalty', hanja: '罰' });
    const sting = '벌에 쏘였다';
    expect(words(sting, ['벌/NNG', '에/JKB'], ['쏘이/VV', '었/EP', '다/EF'])[0]).toMatchObject({ gloss: 'bee' });
    // Past one word between them.
    const hard = '벌을 크게 받았다';
    expect(words(hard, ['벌/NNG', '을/JKO'], ['크/VA', '게/EC'], ['받/VV', '았/EP', '다/EF'])[0]).toMatchObject({ gloss: 'punishment; penalty' });
  });

  it('reads a noun after a number as the counter spelled like it', () => {
    const text = '두 달 동안';
    expect(words(text, ['두/MM'], ['달/NNG'], ['동안/NNG'])[1]).toMatchObject({ gloss: 'month' });
    const moon = '달이 밝다';
    expect(words(moon, ['달/NNG', '이/JKS'], ['밝/VA', '다/EF'])[0]).toMatchObject({ gloss: 'month; moon' });
    // 한 as 하다's "did" is no number: 한 말 is "what (he) said".
    const said = '그가 한 말';
    expect(words(said, ['그/NP', '가/JKS'], ['하/VV', 'ᆫ/ETM'], ['말/NNG'])[2]!.gloss).not.toBe('end');
  });

  it('gives a word with one entry in the learners’ dictionary that sense, where Wiktionary has others spelled the same way', () => {
    const text = '당장은 없다';
    expect(words(text, ['당장/NNG', '은/JX'], ['없/VA', '다/EF'])[0]).toMatchObject({ gloss: 'right now', hanja: '當場' });
  });

  it('offers both verbs when an ending drops ㄹ, so 날 can be 나다 or 날다', () => {
    const text = '날 수 없어요';
    expect(words(text, ['나/VV', 'ᆯ/ETM'], ['수/NNB'], ['없/VA', '어요/EF'])[0]).toMatchObject({ lemma: '나다', gloss: expect.stringMatching(/날다 to fly/u) });
    const born = '나서 기뻐요';
    expect(words(born, ['나/VV', '서/EC'], ['기쁘/VA', '어요/EF'])[0]!.gloss ?? '').not.toMatch(/날다/u);
  });

  it('reads Korea’s own numbers of ten and more, and the counter after them (열세 살 "thirteen years old")', () => {
    expect([nativeNumber('열세'), nativeNumber('스물한'), nativeNumber('서른'), nativeNumber('열'), nativeNumber('열매')]).toEqual(['thirteen', 'twenty-one', 'thirty', 'ten', null]);
    const text = '열세 살이 된';
    const [number, age] = words(text, ['열세/MM'], ['살/NNB', '이/JKC'], ['되/VV', 'ᆫ/ETM']);
    expect(number).toMatchObject({ gloss: 'thirteen' });
    expect(age).toMatchObject({ lemma: '살', gloss: 'years old' });
  });
});
