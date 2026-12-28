// @vitest-environment node
import { describe, expect, it, vi } from 'vitest';
import { KiwiBuilder } from 'kiwi-nlp';
import list from '../src/text/analysers/kiwi-files.json';
import { PreparedKiwi, kiwiAnalyser, kiwiTokens, type KiwiMorpheme, type KiwiTokenizer } from '../src/text/analysers/korean-kiwi';

/** Morphemes laid out one after another from `start`, as Kiwi gives them for one word. */
function word(start: number, ...pieces: [string, string][]): KiwiMorpheme[] {
  let position = start;
  return pieces.map(([str, tag]) => {
    const morpheme = { str, tag, position, length: str.length };
    position += str.length;
    return morpheme;
  });
}

/** A word's morphemes where its print is shorter than they are (뛰 + 어 + 다니 + 었 is 뛰어다녔): one letter each, the last ones on its last letters. */
function contracted(text: string, ...pieces: [string, string][]): KiwiMorpheme[] {
  return pieces.map(([str, tag], i) => {
    const position = Math.min(i, text.length - 1);
    return { str, tag, position, length: i === pieces.length - 1 ? text.length - position : 1 };
  });
}

const words = (text: string, morphemes: KiwiMorpheme[]) =>
  kiwiTokens(text, morphemes)
    .filter((t) => t.isWord)
    .map((t) => (t.parts ? [t.text, t.lemma, t.parts] : [t.text, t.lemma]));

describe('kiwiTokens', () => {
  it('gives a particle cut off by a quote mark its own meaning, not a noun spelled the same', () => {
    const text = '“것”도';
    const morphemes = [...word(0, ['“', 'SS']), ...word(1, ['것', 'NNB']), ...word(2, ['”', 'SS']), ...word(3, ['도', 'JX'])];
    const particle = kiwiTokens(text, morphemes).filter((t) => t.isWord).at(-1)!;
    expect([particle.text, particle.gloss]).toEqual(['도', 'also; even']);
  });

  it('gives 고 after a closing quote mark its meaning as the quoting particle, not 고 "the late"', () => {
    const text = '된다"고';
    const morphemes = [...word(0, ['되', 'VV'], ['ᆫ다', 'EF']), ...word(2, ['"', 'SSC']), ...word(3, ['고', 'JKQ'])];
    const particle = kiwiTokens(text, morphemes).filter((t) => t.isWord).at(-1)!;
    expect([particle.text, particle.gloss]).toEqual(['고', 'that, after a quote']);
  });

  it('says what a helping verb written apart adds, not "to throw away" or "to see"', () => {
    const last = (text: string, morphemes: KiwiMorpheme[]) => kiwiTokens(text, morphemes).filter((t) => t.isWord).at(-1)!.gloss;
    expect(last('밟아 버려', [...word(0, ['밟', 'VV'], ['아', 'EC']), ...word(3, ['버리', 'VX'])])).toBe('to do completely, to end up doing (after another verb)');
    expect(last('가고 보니', [...word(0, ['가', 'VV'], ['고', 'EC']), ...word(3, ['보', 'VX'], ['니', 'EC'])])).not.toMatch(/^to try/);
  });

  it('reads a word by the one before it: 수 있다 "can", 쉬워 지다 "to become", and 그들 as "they"', () => {
    const last = (text: string, morphemes: KiwiMorpheme[]) => kiwiTokens(text, morphemes).filter((t) => t.isWord).at(-1)!.gloss;
    expect(last('수 있어', [...word(0, ['수', 'NNB']), ...word(2, ['있', 'VV'], ['어', 'EF'])])).toBe('can (after 수)');
    expect(last('수 없어', [...word(0, ['수', 'NNB']), ...word(2, ['없', 'VA'], ['어', 'EF'])])).toBe('cannot (after 수)');
    expect(last('수밖에 없어', [...word(0, ['수', 'NNB'], ['밖에', 'JX']), ...word(4, ['없', 'VA'], ['어', 'EF'])])).toBe('to have no choice but to (after 수밖에)');
    expect(last('집 있어', [...word(0, ['집', 'NNG']), ...word(2, ['있', 'VV'], ['어', 'EF'])])).not.toMatch(/can/u);
    expect(last('느슨해 지다', [...contracted('느슨해', ['느슨하', 'VA'], ['어', 'EC']), ...word(4, ['지', 'VV'], ['다', 'EF'])])).toMatch(/^to become/u);
    expect(last('그들은', word(0, ['그', 'NP'], ['들', 'XSN'], ['은', 'JX']))).toBe('they, them');
    expect(last('그는', word(0, ['그', 'NP'], ['는', 'JX']))).not.toBe('they, them');
  });

  it('reads 하지만 after a closing quote mark as "but", not as 하다 "to do"', () => {
    const text = '줘!” 하지만';
    const morphemes = [...word(0, ['주', 'VV']), ...word(1, ['!', 'SF'], ['”', 'SSC']), ...word(4, ['하', 'VV'], ['지만', 'EC'])];
    const but = kiwiTokens(text, morphemes).filter((t) => t.isWord).at(-1)!;
    expect([but.lemma, but.wordClass, but.endings]).toEqual(['하지만', 'Conjunction', undefined]);
  });

  it('reads a word before a noun\'s particle as the noun (하마한테 "to the hippo", not 하마 "already")', () => {
    const hippo = kiwiTokens('하마한테', word(0, ['하마', 'MAG'], ['한테', 'JKB'])).find((t) => t.isWord)!;
    expect([hippo.wordClass, hippo.gloss]).toEqual(['Noun', 'hippopotamus; hippo']);
  });

  it('reads kinds of place listed with middle dots as places (읍•면•동), not 면 "side" or 동 "the"', () => {
    const text = '읍•면•동 센터';
    const morphemes = [...word(0, ['읍', 'NNG']), ...word(1, ['•', 'SW']), ...word(2, ['면', 'NNG']), ...word(3, ['•', 'SW']), ...word(4, ['동', 'MM']), ...word(6, ['센터', 'NNG'])];
    const glosses = kiwiTokens(text, morphemes).filter((t) => t.isWord).map((t) => [t.text, t.gloss]);
    expect(glosses.slice(0, 3)).toEqual([['읍', 'town (eup)'], ['면', 'township (myeon)'], ['동', 'neighbourhood (dong)']]);
    const alone = kiwiTokens('면 센터', [...word(0, ['면', 'NNG']), ...word(2, ['센터', 'NNG'])]).filter((t) => t.isWord)[0]!;
    expect(alone.gloss).not.toBe('township (myeon)');
  });

  it('reads a word after a number as a counter, so that a sentence on Japan does not make the 일 of 19일 "Japan"', () => {
    const counter = (text: string, morphemes: KiwiMorpheme[]) => {
      const last = kiwiTokens(text, morphemes).filter((t) => t.isWord).at(-1)!;
      return [last.lemma, last.wordClass, last.gloss];
    };
    expect(counter('19일', word(0, ['19', 'SN'], ['일', 'NNB']))).toEqual(['일', 'Counter', 'day']);
    expect(counter('29도', word(0, ['29', 'SN'], ['도', 'NNB']))).toEqual(['도', 'Counter', 'degree']);
    expect(counter('4천 만원', [...word(0, ['4', 'SN'], ['천', 'NR']), ...word(3, ['만원', 'NNG'])])).toEqual(['만원', 'Counter', 'ten thousand won']);
    expect(counter('제1회', word(0, ['제', 'XPN'], ['1', 'SN'], ['회', 'NNB']))).toEqual(['회', 'Counter', 'time (occurrence); round']);
    expect(counter('시장', word(0, ['시장', 'NNG']))).toEqual(['시장', 'Noun', 'market']);
  });

  it('reads 제 before a number as the ordinal it makes, not "my" (제 5 보병사단 "the 5th infantry division")', () => {
    const first = (text: string, morphemes: KiwiMorpheme[]) => kiwiTokens(text, morphemes)[0]!.gloss;
    expect(first('제 5', [...word(0, ['제', 'XPN']), ...word(2, ['5', 'SN'])])).toContain('number');
    expect(first('제 이름', [...word(0, ['제', 'NP']), ...word(2, ['이름', 'NNG'])])).toBe('I');
  });

  it('gives a suffix cut off by a sign its own meaning (㎡당 "per")', () => {
    const suffix = kiwiTokens('㎡당', [...word(0, ['㎡', 'SW']), ...word(1, ['당', 'XSN'])]).filter((t) => t.isWord).at(-1)!;
    expect([suffix.text, suffix.gloss]).toEqual(['당', 'per']);
  });

  it('does not read a family name as the noun spelled like it (천 회장, not 천 "cloth")', () => {
    const [name] = kiwiTokens('천 회장', [...word(0, ['천', 'NNP']), ...word(2, ['회장', 'NNG'])]);
    expect([name!.wordClass, name!.gloss]).toEqual(['Proper noun', undefined]);
  });

  it('covers the text exactly, breaking words at spaces and punctuation', () => {
    const text = '금도끼를 주었다.';
    const morphemes = [...word(0, ['금', 'NNG'], ['도끼', 'NNG'], ['를', 'JKO']), ...word(5, ['주', 'VV'], ['었', 'EP'], ['다', 'EF']), ...word(8, ['.', 'SF'])];
    expect(kiwiTokens(text, morphemes).map((t) => t.text)).toEqual(['금도끼를', ' ', '주었다', '.']);
    expect(words(text, morphemes)).toEqual([
      ['금도끼를', '금도끼', ['금', '도끼']],
      ['주었다', '주다'],
    ]);
  });

  it('gives a verb the helping verb written apart after its ending (나오고 있어요: "-고 있다", not "-고, and")', () => {
    const [verb] = kiwiTokens('나오고 있어요', [...word(0, ['나오', 'VV'], ['고', 'EC']), ...word(4, ['있', 'VX'], ['어요', 'EF'])]);
    expect(verb!.endings).toEqual(['고/EC', '있/VX']);
    const [other] = kiwiTokens('나오고, 있어요', [...word(0, ['나오', 'VV'], ['고', 'EC']), ...word(3, [',', 'SP']), ...word(5, ['있', 'VX'], ['어요', 'EF'])]);
    expect(other!.endings).toEqual(['고/EC']);
    const [although] = kiwiTokens('가지만 말고', [...word(0, ['가', 'VV'], ['지만', 'EC']), ...word(4, ['말', 'VX'], ['고', 'EC'])]);
    expect(although!.endings).toEqual(['지만/EC']);
  });

  it('reads 물었어요 straight after an animal that bites as "bit", and beside what is said as "asked"', () => {
    const asked = (from: number): KiwiMorpheme[] => [{ str: '묻', tag: 'VV-I', position: from, length: 1 }, { str: '었', tag: 'EP', position: from + 1, length: 1 }, { str: '어요', tag: 'EF', position: from + 2, length: 2 }];
    const verb = (text: string, morphemes: KiwiMorpheme[]) => kiwiTokens(text, morphemes).find((token) => token.text === '물었어요')!;
    const crocodile = (from: number) => word(from, ['악어', 'NNG'], ['가', 'JKS']);
    expect(verb('악어가 물었어요!', [...crocodile(0), ...asked(4)])).toMatchObject({ lemma: '물다', gloss: 'to bite; to pay (a fine)' });
    expect(verb('“왜?” 악어가 물었어요.', [...word(1, ['왜', 'MAG']), ...crocodile(5), ...asked(9)]).lemma).toBe('묻다');
    expect(verb('악어가 물었어요. “왜?”', [...crocodile(0), ...asked(4), ...word(11, ['왜', 'MAG'])]).lemma).toBe('묻다');
    expect(verb('소가 물었어요.', [...word(0, ['소', 'NNG'], ['가', 'JKS']), ...asked(3)]).lemma).toBe('묻다');
  });

  it('drops the irregular mark, so 물었습니다 is 묻다', () => {
    const morphemes = [
      { str: '묻', tag: 'VV-I', position: 0, length: 1 },
      { str: '었', tag: 'EP', position: 1, length: 1 },
      { str: '습니다', tag: 'EF', position: 2, length: 3 },
    ];
    expect(words('물었습니다', morphemes)).toEqual([['물었습니다', '묻다']]);
  });

  it('keeps overlapping morphemes in one word (주 + ᆷ세 in 줌세)', () => {
    const morphemes = [
      { str: '주', tag: 'VV', position: 0, length: 1 },
      { str: 'ᆷ세', tag: 'EF', position: 0, length: 2 },
    ];
    expect(words('줌세', morphemes)).toEqual([['줌세', '주다']]);
  });

  it('joins what Kiwi cuts finer than a headword', () => {
    expect(words('가끔가끔', word(0, ['가끔', 'MAG'], ['가끔', 'MAG']))).toEqual([['가끔가끔', '가끔가끔']]);
    expect(words('못하고', word(0, ['못', 'MAG'], ['하', 'VV'], ['고', 'EC']))).toEqual([['못하고', '못하다']]);
    expect(words('열여덟', word(0, ['열', 'NR'], ['여덟', 'NR']))).toEqual([['열여덟', '열여덟']]);
    expect(words('열두', word(0, ['열', 'NR'], ['두', 'MM']))).toEqual([['열두', '열두']]);
    expect(words('두말없이', word(0, ['두', 'MM'], ['말', 'NNG'], ['없이', 'MAG']))).toEqual([['두말없이', '두말없이']]);
    expect(words('아니하였고', word(0, ['아니', 'IC'], ['하', 'VX'], ['였', 'EP'], ['고', 'EC']))).toEqual([['아니하였고', '아니하다']]);
  });

  it('leaves 안 apart from the verb it negates, and a plural 들 off the noun', () => {
    expect(words('안했나', word(0, ['안', 'MAG'], ['하', 'VV'], ['였', 'EP'], ['나', 'EC']))).toEqual([['안했나', '안']]);
    expect(words('사람들은', word(0, ['사람', 'NNG'], ['들', 'XSN'], ['은', 'JX']))).toEqual([['사람들은', '사람']]);
  });

  it('gives a verb made with 하다 its dictionary form', () => {
    const morphemes = [
      { str: '생각', tag: 'NNG', position: 0, length: 2 },
      { str: '하', tag: 'XSV', position: 2, length: 1 },
      { str: '었', tag: 'EP', position: 2, length: 1 },
      { str: '습니다', tag: 'EF', position: 3, length: 3 },
    ];
    expect(words('생각했습니다', morphemes)).toEqual([['생각했습니다', '생각하다']]);
  });

  it('gives back a ㄹ verb that Kiwi read as another word (아는 사람, 아세요, 어는 점), and leaves the cry 아 alone', () => {
    expect(words('아는', word(0, ['아', 'NNG'], ['는', 'JX']))).toEqual([['아는', '알다']]);
    expect(words('아세요', word(0, ['아', 'IC'], ['세요', 'EF']))).toEqual([['아세요', '알다']]);
    expect(words('어는', word(0, ['어', 'IC'], ['는', 'EC']))).toEqual([['어는', '얼다']]);
    expect(words('아', word(0, ['아', 'IC']))).toEqual([['아', '아']]);
    // A noun with the particle 는 stays a noun unless it is one of the three always read as the verb.
    expect(words('나는', word(0, ['나', 'NP'], ['는', 'JX']))).toEqual([['나는', '나']]);
  });

  it('saves a word under the longer headword the dictionary lists whole: 듯싶다, 크디크다, 캄캄하다', () => {
    expect(words('듯싶은', word(0, ['듯', 'NNB'], ['싶', 'VX'], ['은', 'ETM']))).toEqual([['듯싶은', '듯싶다']]);
    expect(words('크디큰', word(0, ['크', 'VA'], ['디', 'EC'], ['크', 'VA'], ['ᆫ', 'ETM']))).toEqual([['크디큰', '크디크다']]);
    expect(words('캄캄한', word(0, ['캄캄', 'MAG'], ['하', 'XSA'], ['ᆫ', 'ETM']))).toEqual([['캄캄한', '캄캄하다']]);
    expect(kiwiTokens('듯싶은', word(0, ['듯', 'NNB'], ['싶', 'VX'], ['은', 'ETM']))[0]?.wordClass).toBe('Verb');
  });

  it('puts a verb of a -어 form and a verb together again where the dictionaries have it: 뛰어다니다, 떠들다, 골라내다', () => {
    expect(words('뛰어다녔습니다', contracted('뛰어다녔습니다', ['뛰', 'VV'], ['어', 'EC'], ['다니', 'VV'], ['었', 'EP'], ['습니다', 'EF']))).toEqual([['뛰어다녔습니다', '뛰어다니다']]);
    expect(words('잃어버립니다', contracted('잃어버립니다', ['잃', 'VV'], ['어', 'EC'], ['버리', 'VX'], ['ᆸ니다', 'EF']))).toEqual([['잃어버립니다', '잃어버리다']]);
    expect(words('들여다보더니', contracted('들여다보더니', ['들이', 'VV'], ['어다', 'EC'], ['보', 'VV'], ['더니', 'EC']))).toEqual([['들여다보더니', '들여다보다']]);
    expect(words('떠드는', contracted('떠드는', ['뜨', 'VV'], ['어', 'EC'], ['들', 'VX'], ['는', 'ETM']))).toEqual([['떠드는', '떠들다']]);
    expect(words('내놓고', contracted('내놓고', ['내', 'VV'], ['어', 'EC'], ['놓', 'VX'], ['고', 'EC']))).toEqual([['내놓고', '내놓다']]);
    expect(words('골라내기', contracted('골라내기', ['고르', 'VV'], ['아', 'EC'], ['내', 'VX'], ['기', 'ETN']))).toEqual([['골라내기', '골라내다']]);
    // Grammar, not a word of the dictionaries: "ate it all up" stays 먹다 (the pattern -아 버리다 when written apart).
    expect(words('먹어버렸다', contracted('먹어버렸다', ['먹', 'VV'], ['어', 'EC'], ['버리', 'VX'], ['었', 'EP'], ['다', 'EF']))).toEqual([['먹어버렸다', '먹다']]);
  });

  it('keeps the endings and particles after the dictionary word, for the word panel to say what they add', () => {
    const endings = (text: string, morphemes: KiwiMorpheme[]) => kiwiTokens(text, morphemes).find((t) => t.isWord)?.endings;
    expect(endings('돌아왔더니', contracted('돌아왔더니', ['돌아오', 'VV'], ['었', 'EP'], ['더니', 'EC']))).toEqual(['었/EP', '더니/EC']);
    expect(endings('사람이라', word(0, ['사람', 'NNG'], ['이', 'VCP'], ['라', 'EC']))).toEqual(['이/VCP', '라/EC']);
    expect(endings('사람', word(0, ['사람', 'NNG']))).toBeUndefined();
  });

  it('glosses a bound noun by what it follows: a verb (진 채 "still") or a number (두 채 "two houses")', () => {
    const glossOf = (text: string, morphemes: KiwiMorpheme[]) => kiwiTokens(text, morphemes).filter((t) => t.isWord).at(-1)?.gloss;
    expect(glossOf('진 채', [...contracted('진', ['지', 'VV'], ['ᆫ', 'ETM']), ...word(2, ['채', 'NNB'])])).toBe('still; as it is');
    expect(glossOf('두 채', [...word(0, ['두', 'MM']), ...word(2, ['채', 'NNB'])])).toBe('house, building (counter)');
    // 초 after a month or a year is its beginning; after a number, a second.
    expect(glossOf('달 초', [...word(0, ['달', 'NNG']), ...word(2, ['초', 'NNB'])])).toBe('beginning, early part');
    expect(glossOf('십 초', [...word(0, ['십', 'NR']), ...word(2, ['초', 'NNB'])])).toBe('second');
    expect(glossOf('한 번', [...word(0, ['한', 'MM']), ...word(2, ['번', 'NNB'])])).toMatch(/^time/);
  });

  it('reads words written together that should have been apart as the words they are: 한마리, 어느날, 안보여, 화가나서', () => {
    expect(words('한마리의', word(0, ['한', 'MM'], ['마리', 'NNB'], ['의', 'JKG']))).toEqual([['한', '한'], ['마리의', '마리']]);
    expect(words('어느날', word(0, ['어느', 'MM'], ['날', 'NNG']))).toEqual([['어느', '어느'], ['날', '날']]);
    expect(words('안보여', contracted('안보여', ['안', 'MAG'], ['보이', 'VV'], ['어', 'EF']))).toEqual([['안', '안'], ['보여', '보이다']]);
    expect(words('또다른', word(0, ['또', 'MAG'], ['다른', 'MM']))).toEqual([['또', '또'], ['다른', '다른']]);
    expect(words('라고', word(0, ['이', 'VCP'], ['라고', 'EC']).map((m, i) => (i === 0 ? { ...m, length: 0 } : { ...m, position: 0 })))).toEqual([['라고', '라고']]);
    expect(words('화가나서', [...word(0, ['화', 'NNG'], ['가', 'JKS'], ['나', 'VV']), { str: '어서', tag: 'EC', position: 3, length: 1 }])).toEqual([['화가', '화'], ['나서', '나다']]);
    expect(words('어디있어', word(0, ['어디', 'NP'], ['있', 'VA'], ['어', 'EF']))).toEqual([['어디', '어디'], ['있어', '있다']]);
    // A listed word of the same shape stays whole.
    expect(words('못되고', word(0, ['못', 'MAG'], ['되', 'VV'], ['고', 'EC']))[0]).toEqual(['못되고', '못되다']);
    expect(words('한번', word(0, ['한', 'MM'], ['번', 'NNB']))).toEqual([['한번', '한번']]);
  });

  it('reads 어떻게 and 이렇게 as the adverbs the dictionaries list', () => {
    expect(words('어떻게', word(0, ['어떻', 'VA'], ['게', 'EC']))).toEqual([['어떻게', '어떻게']]);
    expect(words('이렇게도', word(0, ['이렇', 'VA'], ['게', 'EC'], ['도', 'JX']))).toEqual([['이렇게도', '이렇게']]);
  });

  it("gives a word spelled like another its usual sense first, with that sense's hanja", () => {
    const token = kiwiTokens('면에서', word(0, ['면', 'NNG'], ['에서', 'JKB'])).find((t) => t.isWord)!;
    expect(token).toMatchObject({ gloss: 'side; face', hanja: '面' });
    // Several met as early: side by side, no hanja claimed.
    const verb = kiwiTokens('써야', contracted('써야', ['쓰', 'VV'], ['어야', 'EC'])).find((t) => t.isWord)!;
    expect(verb.gloss).toBe('to write; to use; to wear');
    expect(verb.hanja).toBeUndefined();
  });

  it('saves 아니라, 아니고, 아닌 and 아니었다 under 아니다', () => {
    expect(words('아니라', word(0, ['아니', 'VCN'], ['라', 'EC']))).toEqual([['아니라', '아니다']]);
    expect(words('아닌', contracted('아닌', ['아니', 'VCN'], ['ᆫ', 'ETM']))).toEqual([['아닌', '아니다']]);
    expect(kiwiTokens('아니고', word(0, ['아니', 'VCN'], ['고', 'EC'])).find((t) => t.isWord)?.endings).toEqual(['고/EC']);
  });

  it('saves a name with 네 "and family" under the name, and says what 네 and 들 add (더즐리네, 사람들)', () => {
    const name = kiwiTokens('더즐리네', word(0, ['더즐리', 'NNP'], ['네', 'XSN'])).find((t) => t.isWord)!;
    expect([name.lemma, name.endings]).toEqual(['더즐리', ['네/XSN']]);
    expect(kiwiTokens('사람들은', word(0, ['사람', 'NNG'], ['들', 'XSN'], ['은', 'JX'])).find((t) => t.isWord)?.endings).toEqual(['들/XSN', '은/JX']);
  });

  it('reads 이전 as "previous", not a family name, and 이르다 after 에 as "to reach", not "early"', () => {
    const previous = kiwiTokens('이전', word(0, ['이', 'NNP'], ['전', 'NNB'])).find((t) => t.isWord)!;
    expect([previous.lemma, previous.wordClass]).toEqual(['이전', 'Noun']);
    expect(previous.gloss).toMatch(/previous/);
    const reach = [...word(0, ['수준', 'NNG'], ['에', 'JKB']), ...contracted('이를까', ['이르', 'VA'], ['ᆯ까', 'EF']).map((m) => ({ ...m, position: m.position + 4 }))];
    expect(kiwiTokens('수준에 이를까', reach).filter((t) => t.isWord).at(-1)).toMatchObject({ wordClass: 'Verb', gloss: 'to reach, to arrive at; to say, to tell' });
    const early = [...word(0, ['결혼하', 'VV'], ['기', 'ETN'], ['에', 'JKB']), ...contracted('이를까', ['이르', 'VA'], ['ᆯ까', 'EF']).map((m) => ({ ...m, position: m.position + 6 }))];
    expect(kiwiTokens('결혼하기에 이를까', early).filter((t) => t.isWord).at(-1)?.wordClass).toBe('Adjective');
  });

  it('glosses 단 before a number as the determiner "just", not 달다 "sweet"', () => {
    expect(kiwiTokens('단', word(0, ['단', 'MM'])).find((t) => t.isWord)?.gloss).toMatch(/^just/);
  });

  it('is not a word without a letter', () => {
    expect(words('60', word(0, ['60', 'SN']))).toEqual([]);
  });
});

const { existsSync, readFileSync } = await vi.importActual<{ existsSync(path: string): boolean; readFileSync(path: string): Uint8Array }>('node:fs');

const MODEL = `public/kiwi/${list.version}`;
const haveModel = list.files.every((file) => existsSync(`${MODEL}/${file.name}`));

// Needs the model files (npm run kiwi-model); about 1.5 s and 800 MB to build.
describe.skipIf(!haveModel)('the Kiwi analyser itself', () => {
  it('splits a passage of the Korean starter book into words with dictionary forms', async () => {
    const builder = await KiwiBuilder.create('node_modules/kiwi-nlp/dist/kiwi-wasm.wasm');
    const modelFiles = Object.fromEntries(list.files.map((f) => [f.name, readFileSync(`${MODEL}/${f.name}`)]));
    const kiwi = await builder.build({ modelFiles, modelType: list.modelType as 'knlm', loadMultiDict: false, loadTypoDict: false });
    const analyser = kiwiAnalyser(kiwi as unknown as KiwiTokenizer);
    const text = '산신령이 금도끼를 들고 나와서 물었습니다. "이것이 네 도끼냐?"';
    const tokens = analyser.tokenize(text);
    expect(tokens.map((t) => t.text).join('')).toBe(text);
    const lemmas = Object.fromEntries(tokens.filter((t) => t.isWord).map((t) => [t.text, t.lemma]));
    expect(lemmas).toMatchObject({ 금도끼를: '금도끼', 물었습니다: '묻다', 나와서: '나오다', 도끼냐: '도끼' });
  }, 60_000);

  it('keeps a name the book uses often whole, where Kiwi alone cuts it into a cry and another word', async () => {
    const builder = await KiwiBuilder.create('node_modules/kiwi-nlp/dist/kiwi-wasm.wasm');
    const modelFiles = Object.fromEntries(list.files.map((f) => [f.name, readFileSync(`${MODEL}/${f.name}`)]));
    const kiwi = (await builder.build({ modelFiles, modelType: list.modelType as 'knlm', loadMultiDict: false, loadTypoDict: false })) as unknown as KiwiTokenizer;
    const book = ['아난시는 거미였어요.', '아난시와 친구들은 숲에 살았어요.', '모두 아난시에게 이야기를 들었어요.', '아난시가 웃었어요.', '심베그위레는 엄마를 잃었어요.', '심베그위레가 울었어요.'];
    expect(kiwiAnalyser(kiwi).tokenize(book[0]!)[0]).not.toMatchObject({ text: '아난시는', lemma: '아난시' });
    const analyser = kiwiAnalyser(kiwi, book);
    for (const [text, name] of [
      ['아난시는 거미였어요.', '아난시'],
      ['그때 아난시와 함께 갔어요.', '아난시'],
      ['심베그위레가 울었어요.', '심베그위레'],
    ] as const) {
      expect(analyser.tokenize(text).find((token) => token.text.startsWith(name))).toMatchObject({ lemma: name, isName: true });
    }
    expect(analyser.tokenize('거미가 숲에 살았어요.').some((token) => token.isName)).toBe(false);
  }, 60_000);
});

describe('PreparedKiwi', () => {
  /** A backend that answers each text with one morpheme per run of letters, all nouns, and counts its calls. */
  function fakeBackend() {
    const asked: string[][] = [];
    const backend = {
      analyse: async (texts: string[]) => {
        asked.push(texts);
        return texts.map((text) => [...text.matchAll(/\p{L}+/gu)].map((m) => ({ str: m[0], tag: 'NNG', position: m.index, length: m[0].length })));
      },
    };
    return { backend, asked };
  }

  it('answers from the texts it prepared, without asking again', async () => {
    const { backend, asked } = fakeBackend();
    const kiwi = new PreparedKiwi(backend, () => {});
    const progress: number[] = [];
    await kiwi.prepare(['나무 도끼', '나무 도끼', '연못'], (f) => progress.push(f));
    expect(asked).toEqual([['나무 도끼', '연못']]);
    expect(progress.at(-1)).toBe(1);
    expect(kiwi.tokenize('나무 도끼').filter((t) => t.isWord).map((t) => t.lemma)).toEqual(['나무', '도끼']);
    expect(asked).toHaveLength(1);
  });

  it('splits a new text at once from words seen before, then asks Kiwi and says when it has refined it', async () => {
    vi.useFakeTimers();
    try {
      const { backend, asked } = fakeBackend();
      const refined = vi.fn();
      const kiwi = new PreparedKiwi(backend, refined);
      await kiwi.prepare(['나무']);
      const first = kiwi.tokenize('나무, 산');
      expect(first.map((t) => [t.text, t.isWord, t.lemma])).toEqual([
        ['나무', true, '나무'],
        [', ', false, undefined],
        ['산', true, undefined],
      ]);
      await vi.runAllTimersAsync();
      expect(asked.at(-1)).toEqual(['나무, 산']);
      expect(refined).toHaveBeenCalledTimes(1);
      expect(kiwi.tokenize('나무, 산').find((t) => t.text === '산')?.lemma).toBe('산');
    } finally {
      vi.useRealTimers();
    }
  });

  it('reads the whole book for names before its words, and splits again a text read before that holds one', async () => {
    // Kiwi does not know 사키마: each text answers it as an unknown noun, and every other run of letters as a noun.
    const backend = {
      analyse: async (texts: string[]) =>
        texts.map((text) =>
          [...text.matchAll(/사키마|\p{L}+/gu)].map((m) => ({ str: m[0], tag: m[0] === '사키마' ? 'NNP' : m[0] === '는' || m[0] === '가' ? 'JX' : 'NNG', position: m.index, length: m[0].length, ...(m[0] === '사키마' && { unknown: true as const }) })),
        ),
    };
    vi.useFakeTimers();
    try {
      const refined = vi.fn();
      const kiwi = new PreparedKiwi(backend, refined);
      await kiwi.prepare(['사키마 노래']);
      expect(kiwi.tokenize('사키마 노래').find((t) => t.text === '사키마')?.isName).toBeUndefined();
      await kiwi.prepare(['사키마는 노래', '사키마가 춤']);
      expect(kiwi.tokenize('사키마는 노래').find((t) => t.text === '사키마는')).toMatchObject({ lemma: '사키마', isName: true });
      // Split before the names were known, so asked for again, and the page told once it is split.
      kiwi.tokenize('사키마 노래');
      await vi.runAllTimersAsync();
      expect(refined).toHaveBeenCalled();
      expect(kiwi.tokenize('사키마 노래').find((t) => t.text === '사키마')).toMatchObject({ isName: true });
    } finally {
      vi.useRealTimers();
    }
  });

  it('does not ask Kiwi about text with no letters', async () => {
    vi.useFakeTimers();
    try {
      const { backend, asked } = fakeBackend();
      const kiwi = new PreparedKiwi(backend, () => {});
      expect(kiwi.tokenize('\n  ')).toEqual([{ text: '\n  ', isWord: false }]);
      await vi.runAllTimersAsync();
      expect(asked).toEqual([]);
    } finally {
      vi.useRealTimers();
    }
  });
});
