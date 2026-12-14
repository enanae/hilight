// @vitest-environment node
import { TokenizerBuilder } from 'lindera-wasm-ko-dic-nodejs';
import { describe, expect, it } from 'vitest';
import { koreanAnalyser, koreanTokens, type LinderaTokenizer } from '../src/text/analysers/korean';

const builder = new TokenizerBuilder();
builder.setDictionary('embedded://ko-dic');
builder.setMode('normal');
const analyser = koreanAnalyser(builder.build() as unknown as LinderaTokenizer);

const words = (text: string) => analyser.tokenize(text).filter((t) => t.isWord);
const summary = (text: string) => words(text).map((t) => [t.text, t.lemma]);
const lemmaOf = (word: string) => summary(word)[0]?.[1];

describe('korean analyser', () => {
  it('reads a whole sentence as one token per printed word', () => {
    const text = '해리는 학교에 가서 친구를 만났다.';
    const tokens = analyser.tokenize(text);
    expect(tokens.map((t) => t.text).join('')).toBe(text);
    expect(tokens.map((t) => [t.text, t.isWord, t.lemma])).toEqual([
      ['해리는', true, '해리'],
      [' ', false, undefined],
      ['학교에', true, '학교'],
      [' ', false, undefined],
      ['가서', true, '가다'],
      [' ', false, undefined],
      ['친구를', true, '친구'],
      [' ', false, undefined],
      ['만났다', true, '만나다'],
      ['.', false, undefined],
    ]);
  });

  it('puts right the words ko-dic misreads in the starter book', () => {
    // 한 alone is "one", not 하다; 그러한 still is 그러하다.
    expect(summary('나무꾼 한 사람이')).toEqual([['나무꾼', '나무꾼'], ['한', '한'], ['사람이', '사람']]);
    expect(lemmaOf('그러한')).toBe('그러하다');
    // 그것이 is 그것, not the interjection 그.
    expect(summary('“예, 그것이 제 것이올시다.”')[1]).toEqual(['그것이', '그것']);
    // The old ending -ㅁ세 is a verb's promise, not a noun and 세다; the noun 감세 and 힘세다 stay.
    expect(summary('내가 찾아다 줌세.')[2]).toEqual(['줌세', '주다']);
    expect(lemmaOf('감세')).toBe('감세');
    expect(lemmaOf('힘센')).toBe('힘세다');
    // After a quotation, 물었다 asks (묻다); a dog that 물었다 bites (물다).
    expect(summary('이것이냐고 물었으므로 또')[1]).toEqual(['물었으므로', '묻다']);
    expect(summary('개가 물었다.')[1]).toEqual(['물었다', '물다']);
  });

  it('saves a noun under itself, whatever particle follows', () => {
    for (const word of ['해리는', '해리가', '해리의', '해리에게']) expect(lemmaOf(word)).toBe('해리');
    expect(lemmaOf('친구의')).toBe('친구');
    expect(lemmaOf('그것은')).toBe('그것');
    expect(lemmaOf('이건')).toBe('이거');
    expect(lemmaOf('한국어를')).toBe('한국어');
  });

  it('saves a verb or adjective under its stem with 다', () => {
    const cases: [string, string][] = [
      ['가서', '가다'],
      ['만났다', '만나다'],
      ['읽었습니다', '읽다'],
      ['아름다웠다', '아름답다'],
      ['아름다운', '아름답다'],
      ['예쁜', '예쁘다'],
      ['몰라요', '모르다'],
      ['돼요', '되다'],
      ['했다', '하다'],
    ];
    for (const [word, lemma] of cases) expect(summary(word)).toEqual([[word, lemma]]);
  });

  it('saves a word under the longer headword the dictionary lists whole (Ane, 14 Dec: 듯싶은 was 싶다 "to want")', () => {
    expect(lemmaOf('듯싶은')).toBe('듯싶다');
    expect(lemmaOf('크디큰')).toBe('크디크다');
    expect(lemmaOf('가벼워졌다')).toBe('가벼워지다');
    expect(lemmaOf('잘하는')).toBe('잘하다');
    // Not a headword the morphemes only resemble: 편하지 않다 "not comfortable" is no 편찮다 "unwell".
    expect(summary('편하지 않다')).toEqual([
      ['편하지', '편하다'],
      ['않다', '않다'],
    ]);
  });

  it('keeps each word of a verb with an auxiliary apart', () => {
    expect(summary('먹고 싶지 않았어요')).toEqual([
      ['먹고', '먹다'],
      ['싶지', '싶다'],
      ['않았어요', '않다'],
    ]);
  });

  it('saves a noun with 하 or 되 as one verb', () => {
    expect(lemmaOf('공부했다')).toBe('공부하다');
    expect(lemmaOf('사랑해요')).toBe('사랑하다');
    expect(lemmaOf('공부하고')).toBe('공부하다');
    expect(lemmaOf('시작되었다')).toBe('시작되다');
    expect(lemmaOf('깨끗한')).toBe('깨끗하다');
    expect(lemmaOf('행복하게')).toBe('행복하다');
  });

  it('drops the copula after a noun', () => {
    expect(lemmaOf('학생이다')).toBe('학생');
    expect(lemmaOf('학생입니다')).toBe('학생');
    expect(lemmaOf('의사였다')).toBe('의사');
    expect(lemmaOf('역사적인')).toBe('역사적');
  });

  it('keeps a noun suffix and a prefix on the noun, but not the plural', () => {
    expect(lemmaOf('선생님들은')).toBe('선생님');
    expect(lemmaOf('친구들과')).toBe('친구');
    expect(lemmaOf('하나씩')).toBe('하나');
    expect(lemmaOf('맏아들')).toBe('맏아들');
    expect(lemmaOf('맨손으로')).toBe('맨손');
  });

  it('saves a number with a counter under the counter', () => {
    expect(summary('2024년에')).toEqual([['2024년에', '년']]);
    expect(lemmaOf('제1장')).toBe('장');
  });

  it('passes over an ending lindera put at the start of a word', () => {
    // ko-dic cuts 것이다 as ᆯ+것+이 (one fused piece) + 다.
    expect(lemmaOf('것이다')).toBe('것');
  });

  it('keeps punctuation, spaces and bare numbers out of words', () => {
    const text = '"안녕!" 그가 말했다… 3.14, 10% 그리고 1,000원.';
    const tokens = analyser.tokenize(text);
    expect(tokens.map((t) => t.text).join('')).toBe(text);
    expect(summary(text)).toEqual([
      ['안녕', '안녕'],
      ['그가', '그'],
      ['말했다', '말하다'],
      ['그리고', '그리고'],
      ['000원', '원'],
    ]);
    for (const t of tokens) if (!t.isWord) expect(t.lemma).toBeUndefined();
  });

  it('reads Latin letters and Hanja as words', () => {
    expect(summary('iPhone을 샀다')).toEqual([
      ['iPhone을', 'iphone'],
      ['샀다', '사다'],
    ]);
    expect(summary('abc123')).toEqual([['abc123', 'abc']]);
    // ko-dic cuts it as 韓 + 國語; a one-syllable part makes the stem one word.
    expect(summary('韓國語를')).toEqual([['韓國語를', '韓國語']]);
  });

  it('saves a word with a Hanja gloss after it under the Hangul word', () => {
    const cases: [string, string][] = [
      ['출창出窓', '출창'],
      ['출창出窓을', '출창'],
      ['결정決定했다', '결정하다'],
      ['한국어韓國語를', '한국어'],
      ['학교學校에서', '학교'],
      ['韓國語를', '韓國語'],
    ];
    for (const [word, lemma] of cases) expect(summary(word), word).toEqual([[word, lemma]]);
    const text = '그는 출창出窓을 열고 학교學校에서 결정決定했다.';
    expect(analyser.tokenize(text).map((t) => t.text).join('')).toBe(text);
    expect(summary(text)).toEqual([
      ['그는', '그'],
      ['출창出窓을', '출창'],
      ['열고', '열다'],
      ['학교學校에서', '학교'],
      ['결정決定했다', '결정하다'],
    ]);
    // The brackets break the word, so the bracketed Hanja is a word of its own.
    expect(summary('출창(出窓)을')).toEqual([
      ['출창', '출창'],
      ['出窓', '出窓'],
      ['을', '을'],
    ]);
  });

  it('saves a name ko-dic chopped into fragments as printed', () => {
    const cases: [string, string][] = [
      ['더즐리', '더즐리'],
      ['더즐리네', '더즐리'],
      ['해그리드는', '해그리드'],
      ['해그리드였다', '해그리드'],
      ['그루닝스', '그루닝스'],
      ['맥고나걸', '맥고나걸'],
      ['덤블도어가', '덤블도어'],
      ['비밀이', '비밀'],
      ['해리의', '해리'],
    ];
    for (const [word, lemma] of cases) expect(summary(word)).toEqual([[word, lemma]]);
    // Before a space ko-dic tags the 리 of 더즐리 as an ending.
    expect(summary('더즐리 씨는')).toEqual([
      ['더즐리', '더즐리'],
      ['씨는', '씨'],
    ]);
  });

  it('keeps known names and words with one content piece as before', () => {
    expect(lemmaOf('호그와트에')).toBe('호그와트');
    expect(lemmaOf('두들리는')).toBe('두들리');
    expect(lemmaOf('볼드모트를')).toBe('볼드모트');
    expect(lemmaOf('일했다')).toBe('일하다');
    expect(lemmaOf('못했다')).toBe('못하다');
    expect(lemmaOf('행동했다')).toBe('행동하다');
    expect(lemmaOf('찾아가서')).toBe('찾아가다');
    expect(lemmaOf('학교생활은')).toBe('학교생활');
  });

  it('saves a noun with a verb stem after it as one verb', () => {
    expect(lemmaOf('환영받지')).toBe('환영받다');
  });

  it('saves each form of a chopped name in the book under the whole name', () => {
    const lemmas = (text: string) => Object.fromEntries(summary(text));
    expect(lemmas('“해그리드가 늦는군요.')).toEqual({ 해그리드가: '해그리드', 늦는군요: '늦다' });
    expect(lemmas('해그리드는 자주…… 방금 뭐였죠?')).toMatchObject({ 해그리드는: '해그리드', 뭐였죠: '뭐' });
    expect(
      lemmas('덤블도어가 나지막한 정원 담장을 넘어 현관으로 걸어가는 동안 맥고나걸 교수는 해그리드의 팔을 조심조심 다독이며 소곤거렸다.'),
    ).toMatchObject({
      덤블도어가: '덤블도어',
      나지막한: '나지막하다',
      넘어: '넘다',
      걸어가는: '걸어가다',
      맥고나걸: '맥고나걸',
      해그리드의: '해그리드',
      다독이며: '다독이다',
      소곤거렸다: '소곤거리다',
    });
    expect(
      lemmas('알버스 덤블도어는 이름부터 부츠에 이르는 그의 모든 것이 전혀 환영받지 못하는 거리에 막 도착했다는 사실을 눈치채지 못한 것 같았다.'),
    ).toMatchObject({
      알버스: '알버스',
      덤블도어는: '덤블도어',
      이르는: '이르다',
      환영받지: '환영받다',
      못하는: '못하다',
      도착했다는: '도착하다',
      눈치채지: '눈치채다',
      같았다: '같다',
    });
    expect(lemmas('이 남자의 이름은 알버스 덤블도어였다.')).toMatchObject({ 남자의: '남자', 덤블도어였다: '덤블도어' });
    expect(lemmas('맥고나걸 교수가 덤블도어에게 날카로운 시선을 던지며 말했다.')).toMatchObject({
      맥고나걸: '맥고나걸',
      덤블도어에게: '덤블도어',
      날카로운: '날카롭다',
      말했다: '말하다',
    });
    expect(lemmaOf('해그리드')).toBe('해그리드');
    expect(lemmaOf('덤블도어')).toBe('덤블도어');
    expect(lemmaOf('덤블도어의')).toBe('덤블도어');
  });

  it('reads 해리 the same with each particle in a sentence', () => {
    expect(summary('해리가 해리의 방에서 책을 읽었습니다.')).toEqual([
      ['해리가', '해리'],
      ['해리의', '해리'],
      ['방에서', '방'],
      ['책을', '책'],
      ['읽었습니다', '읽다'],
    ]);
  });

  it('lists the words a compound saved whole is made of', () => {
    const partsOf = (word: string) => words(word)[0]?.parts;
    expect(partsOf('이웃사람')).toEqual(['이웃', '사람']);
    expect(partsOf('학교생활은')).toEqual(['학교', '생활']);
    for (const word of ['해그리드가', '해그리드의', '더즐리', '해리의', '맥고나걸', '비밀이', '맨손으로', '공부했다', '가서', '학생입니다']) {
      expect(partsOf(word), word).toBeUndefined();
    }
    // ko-dic reads this name as two real nouns, 덤블 + 도어, like a compound.
    expect(partsOf('덤블도어는')).toEqual(['덤블', '도어']);
  });

  it('gives no parts when a piece is short, unknown or a dependent noun, or the word goes on with 하다', () => {
    const piece = (surface: string, tag: string, byte: number, is_unknown = false) => ({
      surface,
      details: [tag, '*', '*', surface, '*', '*', '*', '*'],
      byte_start: byte,
      byte_end: byte + surface.length * 3,
      is_unknown,
    });
    const tokenOf = (pieces: ReturnType<typeof piece>[]) =>
      koreanTokens(pieces.map((p) => p.surface).join(''), pieces)[0]!;
    expect(tokenOf([piece('학교', 'NNG', 0), piece('생활', 'NNG', 6)])).toEqual({
      text: '학교생활',
      isWord: true,
      lemma: '학교생활',
      parts: ['학교', '생활'],
    });
    expect(tokenOf([piece('해', 'NNG', 0), piece('그리드', 'NNG', 3)]).parts).toBeUndefined();
    expect(tokenOf([piece('학교', 'NNG', 0), piece('생활', 'NNG', 6, true)]).parts).toBeUndefined();
    expect(tokenOf([piece('학교', 'NNG', 0), piece('생활', 'NNB', 6)]).parts).toBeUndefined();
    const verb = tokenOf([piece('학교', 'NNG', 0), piece('생활', 'NNG', 6), piece('하', 'XSV', 12), piece('다', 'EF', 15)]);
    expect([verb.lemma, verb.parts]).toEqual(['학교생활하다', undefined]);
  });

  it('covers text that no piece covers', () => {
    const tokens = koreanTokens('  가서  ', [
      { surface: '가', details: ['VV', '*', 'F', '가', '*', '*', '*', '*'], byte_start: 2, byte_end: 5, is_unknown: false },
      { surface: '서', details: ['EC', '*', 'F', '서', '*', '*', '*', '*'], byte_start: 5, byte_end: 8, is_unknown: false },
    ]);
    expect(tokens).toEqual([
      { text: '  ', isWord: false },
      { text: '가서', isWord: true, lemma: '가다', wordClass: 'Verb' },
      { text: '  ', isWord: false },
    ]);
  });
});
