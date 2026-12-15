// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { KoreanNames, kiwiMorphemes, particlesOf } from '../src/text/analysers/korean-names';
import { kiwiTokens, type KiwiMorpheme } from '../src/text/analysers/korean-kiwi';

/** Morphemes from "str/TAG" pieces laid end to end over the text, a space between words; "?" marks one Kiwi does not know. */
function read(text: string, ...words: string[][]): KiwiMorpheme[] {
  const out: KiwiMorpheme[] = [];
  let position = 0;
  for (const word of words) {
    position = text.indexOf(word[0]!.split('/')[0]!.replace(/^\p{P}/u, ''), position) - (/^\p{P}/u.test(word[0]!) ? 1 : 0);
    for (const piece of word) {
      const [str, tag] = piece.replace('?', '').split('/') as [string, string];
      out.push({ str, tag, position, length: str.length, ...(piece.endsWith('?') && { unknown: true as const }) });
      position += str.length;
    }
  }
  return out;
}

describe('particlesOf', () => {
  it('reads one or two particles, and nothing else', () => {
    expect(particlesOf('')).toEqual([]);
    expect(particlesOf('에게')).toEqual(['에게']);
    expect(particlesOf('에게는')).toEqual(['에게', '는']);
    expect(particlesOf('하며')).toBeNull();
  });

  it('takes a particle only when it suits the sound before it (이/가, 은/는, 아/야)', () => {
    expect(particlesOf('아', '미')).toBeNull();
    expect(particlesOf('야', '미')).toEqual(['야']);
    expect(particlesOf('가', '책')).toBeNull();
    expect(particlesOf('로', '말')).toEqual(['로']);
    expect(particlesOf('으로', '말')).toBeNull();
  });
});

describe('KoreanNames', () => {
  it('finds a noun Kiwi does not know that the book uses with particles, and keeps it whole with them', () => {
    const texts = ['라힘은 웃었다.', '라힘에게 갔다.', '라힘을 봤다.'];
    const names = new KoreanNames();
    const pieces = [
      read(texts[0]!, ['라힘/NNP?', '은/JX'], ['웃/VV', '었/EP', '다/EF']),
      read(texts[1]!, ['라/NNG', '힘/NNG', '에게/JKB'], ['가/VV', '았/EP', '다/EF']),
      read(texts[2]!, ['라힘/NNG?', '을/JKO'], ['보/VV', '았/EP', '다/EF']),
    ];
    expect(names.learn(texts, pieces)).toEqual(['라힘']);
    const text = '라힘이 왔다.';
    const tokens = kiwiTokens(text, read(text, ['라/NNG', '힘/NNG', '이/JKS'], ['오/VV', '았/EP', '다/EF']), names);
    expect(tokens[0]).toMatchObject({ text: '라힘이', lemma: '라힘', isName: true });
  });

  it('finds a word Kiwi cuts into a cry and another word, used often with different particles', () => {
    const texts = ['아난시는 거미.', '아난시와 친구.', '아난시에게 줬다.'];
    const cut = (text: string, particle: string) => read(text, ['아/IC', '난시/NNG', particle]);
    const names = new KoreanNames();
    expect(names.learn(texts, [cut(texts[0]!, '는/JX'), cut(texts[1]!, '와/JC'), cut(texts[2]!, '에게/JKB')])).toEqual(['아난시']);
  });

  it('takes a particle Kiwi read as part of the name, or as a verb, as the particle', () => {
    const names = new KoreanNames();
    const texts = ['진질레는 갔다.', '진질레가 왔다.'];
    names.learn(texts, [read(texts[0]!, ['진질레/NNG?', '는/JX']), read(texts[1]!, ['진질레/NNG?', '가/JKS'])]);
    const glued = '진질레와 갔다.';
    expect(kiwiTokens(glued, read(glued, ['진질레와/NNG?'], ['가/VV', '았/EP', '다/EF']), names)[0]).toMatchObject({ text: '진질레와', lemma: '진질레', isName: true, endings: ['와/JC'] });
    const verb = '진질레가 왔다.';
    expect(kiwiTokens(verb, read(verb, ['진질/NNG', '레/NNG', '가/VV'], ['오/VV', '았/EP', '다/EF']), names)[0]).toMatchObject({ text: '진질레가', lemma: '진질레', isName: true });
  });

  it('leaves alone words Kiwi knows, compounds, verbs before endings that look like particles, and a common noun used once', () => {
    const texts = ['어디에 갔니?', '어디께 있다.', '꿀잡이새의 노래.', '꿀잡이새가 운다.', '그르렁거리는 소리.', '그르렁거리는 개.', '마고즈위는 왔다.'];
    const names = new KoreanNames();
    const found = names.learn(texts, [
      read(texts[0]!, ['어디/NP', '에/JKB']),
      read(texts[1]!, ['어디께/NNG?']),
      read(texts[2]!, ['꿀/NNG', '잡이/NNG', '새/NNG', '의/JKG']),
      read(texts[3]!, ['꿀잡이새/NNP?', '가/JKS']),
      read(texts[4]!, ['그르렁거리/NNP?', '는/JX']),
      read(texts[5]!, ['그르렁거리/NNP?', '는/JX']),
      read(texts[6]!, ['마고즈위/NNG?', '는/JX']),
    ]);
    expect(found).toEqual([]);
  });

  it('finds a proper noun Kiwi does not know the first time, with a particle after it', () => {
    const texts = ['템바는 웃었다.', '자넬레가 왔다.'];
    const names = new KoreanNames();
    const found = names.learn(texts, [read(texts[0]!, ['템바/NNP?', '는/JX'], ['웃/VV', '었/EP', '다/EF']), read(texts[1]!, ['자네/NP', 'ᆯ/JKO', '레/NNG', '가/JKS'], ['오/VV', '았/EP', '다/EF'])]);
    expect(found.sort()).toEqual(['자넬레', '템바']);
  });

  it('does not cut a name that ends like a particle that cannot follow the sound before it', () => {
    const texts = ['노르치아는 컸다.', '노르치아의 집.', '노르치아에 갔다.'];
    const names = new KoreanNames();
    const found = names.learn(texts, texts.map((text) => read(text, [`노르치아/NNP?`, `${text.slice(4, text.indexOf(' '))}/JX`])));
    expect(found).toEqual(['노르치아']);
  });

  it('takes a proper noun Kiwi knows for a name where Kiwi also cuts it oddly (해리 as 하 + -어 + 리)', () => {
    const texts = ['해리는 웃었다.', '해리가 왔다.', '해리가 갔다.'];
    const names = new KoreanNames();
    const found = names.learn(texts, [read(texts[0]!, ['해리/NNP', '는/JX']), read(texts[1]!, ['해리/NNP', '가/JKS']), read(texts[2]!, ['하/VV', '어/EC', '리/NNG', '가/JKS'])]);
    expect(found).toEqual(['해리']);
    const plain = ['하마는 컸다.', '하마가 왔다.', '하마를 봤다.'];
    expect(new KoreanNames().learn(plain, [read(plain[0]!, ['하마/NNP', '는/JX']), read(plain[1]!, ['하마/NNP', '가/JKS']), read(plain[2]!, ['하마/NNP', '를/JKO'])])).toEqual([]);
  });

  it('does not take a shorter word with a particle glued on for a name of its own', () => {
    const texts = ['플렌은 크다.', '플렌에 갔다.', '플렌으로 갔다.', '플렌으로 왔다.'];
    const names = new KoreanNames();
    const found = names.learn(texts, [read(texts[0]!, ['플렌/NNP?', '은/JX']), read(texts[1]!, ['플렌/NNP?', '에/JKB']), read(texts[2]!, ['플렌으/NNG?', '로/JKB']), read(texts[3]!, ['플렌으/NNG?', '로/JKB'])]);
    expect(found).toEqual(['플렌']);
    const text = '플렌으로 갔다.';
    expect(kiwiTokens(text, read(text, ['플렌으/NNG?', '로/JKB']), names)[0]).toMatchObject({ lemma: '플렌', isName: true });
  });

  it('marks as unknown only Hangul nouns Kiwi numbers among its stand-ins', () => {
    const kiwi = {
      tokenize: () => [
        { str: '사키마', tag: 'NNP', position: 0, length: 3, morphId: 3 },
        { str: '는', tag: 'JX', position: 3, length: 1, morphId: 63081 },
        { str: 'Kim', tag: 'SL', position: 5, length: 3, morphId: 10 },
      ],
    };
    expect(kiwiMorphemes(kiwi, '사키마는 Kim').map((m) => m.unknown ?? false)).toEqual([true, false, false]);
  });
});
