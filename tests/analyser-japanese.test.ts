// @vitest-environment node
import { TokenizerBuilder } from 'lindera-wasm-ipadic-nodejs';
import { describe, expect, it } from 'vitest';
import { japaneseAnalyser, japaneseTokens, type LinderaTokenizer } from '../src/text/analysers/japanese';
import { HELPER_NOT_ENDING } from '../src/text/analysers/japanese-word-class';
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

  it('keeps a four-character idiom IPADIC cuts apart as one word, with its reading', () => {
    expect(summary('彼は問答無用で帰った。')).toContainEqual(['問答無用', '問答無用']);
    expect(summary('一意専心に励む。')).toContainEqual(['一意専心', '一意専心']);
    expect(words('問答無用だ。')[0]!.reading).toBe('もんどうむよう');
    // Words that only spell an idiom across a gap, or with more kanji, are left as they are.
    expect(summary('問答、無用。')).toEqual([['問答', '問答'], ['無用', '無用']]);
  });

  it('reads a katakana word IPADIC cut at a small ッ or down to one kana as one word', () => {
    const cut = (text: string) => summary(text).map(([word]) => word);
    expect(cut('キャッサバを食べた。')[0]).toBe('キャッサバ');
    expect(cut('アナンシは笑った。')[0]).toBe('アナンシ');
    // Two words IPADIC knows stay two.
    expect(cut('ライバルグループと戦う。').slice(0, 2)).toEqual(['ライバル', 'グループ']);
  });

  it('reads かれ before a particle as "he", not a form of かれる "to dry up"', () => {
    expect(summary('かれの戸口は低すぎた。')[0]).toEqual(['かれ', 'かれ']);
    expect(summary('井戸がかれて困った。')).toContainEqual(['かれて', 'かれる']);
  });

  it('reads そう after a whole verb, an adjective or a past as "I hear", and after a stem as "looks"', () => {
    const classOfSou = (text: string) => words(text).find((word) => word.text === 'そう')?.wordClass;
    for (const text of ['雪が降るそうだ。', 'とても難しいそうだ。', '大きな町があったそうな。', '彼は病気だそうです。']) expect(classOfSou(text), text).toBe(HELPER_NOT_ENDING);
    for (const text of ['雨が降りそうだ。', '父は忙しそうに働く。', '彼は元気そうに見えた。']) expect(classOfSou(text), text).toBe('Suffix');
    expect(classOfSou('そう思わない人もいる。')).toBe('Adverb');
  });

  it('reads 夢みたい as "like a dream", not "want to dream"', () => {
    expect(summary('まるで夢みたいだった。').map(([text]) => text)).toEqual(['まるで', '夢', 'みたい', 'だった']);
    expect(summary('幸せを夢みていた。').map(([, lemma]) => lemma)).toContain('夢みる');
  });

  it('reads 降り after rain or snow as "to fall", and after a train as "to get off"', () => {
    expect(summary('雨が降りそうな日。').map(([, lemma]) => lemma)).toContain('降る');
    expect(summary('雪も降りました。').map(([, lemma]) => lemma)).toContain('降る');
    expect(summary('電車を降りました。').map(([, lemma]) => lemma)).toContain('降りる');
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

  it('ends a word at the conditional ば: what follows is the grammar pattern around it (〜なければならない)', () => {
    expect(summary('行かなければならない。')).toEqual([
      ['行かなければ', '行く'],
      ['ならない', 'なる'],
    ]);
    expect(summary('しなければいけない')).toEqual([
      ['しなければ', 'する'],
      ['いけない', 'いける'],
    ]);
    expect(summary('行けば')).toEqual([['行けば', '行く']]);
  });

  it('joins a noun with the suffix that makes a new noun of it, keeping the pieces as parts (引取り手, 受取り人)', () => {
    const word = (text: string) => words(text).map((t) => [t.text, t.lemma, t.parts]);
    expect(word('引取り手のない')[0]).toEqual(['引取り手', '引取り手', ['引', '取り', '手']]);
    expect(word('受取り人')).toEqual([['受取り人', '受取り人', ['受取り', '人']]]);
    expect(summary('見張り番')).toEqual([['見張り番', '見張り番']]);
    // Plural and polite endings are the noun itself, not a new word.
    expect(summary('子供たちが')).toEqual([['子供', '子供'], ['たち', 'たち'], ['が', 'が']]);
  });

  it('joins a prefix with its noun, and a person’s suffix after a prefixed noun', () => {
    expect(summary('お婆ちゃんは忙しそう。').slice(0, 1)).toEqual([['お婆ちゃん', 'お婆ちゃん']]);
    expect(words('お爺ちゃんも来た。')[0]).toMatchObject({ text: 'お爺ちゃん', parts: ['お', '爺', 'ちゃん'] });
    expect(summary('お姉さんが言った。')[0]).toEqual(['お姉さん', 'お姉さん']);
    expect(summary('不機嫌な顔')[0]).toEqual(['不機嫌', '不機嫌']);
    // No prefix: the name and its suffix stay apart; the prefixed noun takes no copula.
    expect(summary('田中さんが来た。').slice(0, 2)).toEqual([['田中', '田中'], ['さん', 'さん']]);
    expect(summary('お金だ。')).toEqual([['お金', 'お金'], ['だ', 'だ']]);
  });

  it('cuts また from an unknown word after it (またはらぺこ, not または + ら + ぺこ)', () => {
    expect(summary('またはらぺこになるまではね。').slice(0, 3)).toEqual([['また', 'また'], ['はらぺこ', 'はらぺこ'], ['に', 'に']]);
    expect(summary('黒または白').map(([text]) => text)).toEqual(['黒', 'または', '白']);
  });

  it('reads a word in hiragana IPADIC does not know as one word, without the particles after it', () => {
    expect(summary('はらぺこのワニ')).toEqual([['はらぺこ', 'はらぺこ'], ['の', 'の'], ['ワニ', 'ワニ']]);
    expect(summary('ワニははらぺこじゃありません。').map(([text]) => text)).toEqual(['ワニ', 'は', 'はらぺこ', 'じゃ', 'ありません']);
    // A small kana stays with the sound before it.
    expect(summary('ざあっと').map(([text]) => text)).not.toContain('っと');
  });

  it('reads 或る as one adnominal, not 或 and a classical る', () => {
    expect(summary('或る日')).toEqual([['或る', '或る'], ['日', '日']]);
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

  it('marks particles, auxiliaries standing alone, and the nouns の and ん as grammar', () => {
    const grammar = (text: string) => words(text).map((t) => [t.text, t.isGrammar === true]);
    expect(grammar('彼のことはよく知らないんだ。')).toEqual([
      ['彼', false],
      ['の', true],
      ['こと', false],
      ['は', true],
      ['よく', false],
      ['知らない', false],
      ['ん', true],
      ['だ', true],
    ]);
    expect(grammar('しかし、この本は面白いですね。')).toEqual([
      ['しかし', false],
      ['この', false],
      ['本', false],
      ['は', true],
      ['面白いです', false],
      ['ね', true],
    ]);
    // An auxiliary inside an inflected word is part of a word that is vocabulary.
    expect(grammar('学生だった。食べました')).toEqual([
      ['学生', false],
      ['だった', true],
      ['食べました', false],
    ]);
  });

  it('gives a compound verb split by IPADIC its own dictionary form, with its parts', () => {
    const cases: [string, string][] = [
      ['見なおした', '見なおす'],
      ['歩きまわった', '歩きまわる'],
      ['走りだした', '走りだす'],
      ['泣きさけんだ', '泣きさけぶ'],
      ['振りかえった', '振りかえる'],
      ['切りぬけた', '切りぬける'],
      ['見なおしていた', '見なおす'],
      // A second half IPADIC tags 非自立, in kanji or kana.
      ['泣き出す', '泣き出す'],
      ['眠り続ける', '眠り続ける'],
      ['考えなおす', '考えなおす'],
      ['巻きつける', '巻きつける'],
      // Compounds that are one dictionary entry already.
      ['見直した', '見直す'],
      ['引きずりこまれた', '引きずりこむ'],
      ['見つめていた', '見つめる'],
    ];
    for (const [text, lemma] of cases) expect(summary(`${text}。`)).toEqual([[text, lemma]]);
    expect(words('見なおした')[0]?.parts).toEqual(['見る', 'なおす']);
    expect(words('見直した')[0]?.parts).toBeUndefined();
  });

  it('keeps a continuative or a noun apart from a following verb in kanji that IPADIC tags 自立', () => {
    expect(summary('休み取った')).toEqual([['休み', '休み'], ['取った', '取る']]);
    expect(summary('お祭り行こうよ')).toEqual([['お祭り', 'お祭り'], ['行こう', '行く'], ['よ', 'よ']]);
    expect(summary('答え言った')).toEqual([['答え', '答え'], ['言った', '言う']]);
    expect(summary('仕事終わり飲みに行く')).toEqual([['仕事', '仕事'], ['終わり', '終わる'], ['飲み', '飲む'], ['に', 'に'], ['行く', '行く']]);
    expect(summary('手を振り走り出した')).toEqual([['手', '手'], ['を', 'を'], ['振り', '振る'], ['走り出した', '走り出す']]);
    // The known loss: compounds IPADIC lacks whose second half is such a verb.
    expect(summary('跳び上がった')).toEqual([['跳び', '跳ぶ'], ['上がった', '上がる']]);
  });

  it('keeps a continuative apart from a verb after a comma, a contraction or a polite ending', () => {
    expect(summary('食べ、飲んだ')).toEqual([['食べ', '食べる'], ['飲んだ', '飲む']]);
    expect(summary('見てる')).toEqual([['見てる', '見る']]);
    expect(summary('読みなさい')).toEqual([['読みなさい', '読む']]);
    expect(summary('考えだ')).toEqual([['考え', '考え'], ['だ', 'だ']]);
    expect(summary('彼の帰りを待った')).toEqual([['彼', '彼'], ['の', 'の'], ['帰り', '帰り'], ['を', 'を'], ['待った', '待つ']]);
  });

  it('gives readings in hiragana to words with kanji only, none to words in kana (Ane, 17 Dec)', () => {
    const [harry, wa, , , self, , told] = words('ハリーはきっぱりと自分に言い聞かせた');
    expect(harry?.reading).toBeUndefined();
    expect(wa?.reading).toBeUndefined();
    expect(self?.reading).toBe('じぶん');
    expect(told?.reading).toBe('いいきかせた');
  });

  it('makes a number and its counter one word, saved as printed', () => {
    expect(summary('一人の下人が')).toEqual([['一人', '一人'], ['の', 'の'], ['下人', '下人'], ['が', 'が']]);
    expect(summary('二三人は')).toEqual([['二三人', '二三人'], ['は', 'は']]);
  });

  it('gives a number and its counter their parts, for when the whole has no entry (first-page check: 二三人, 四五日)', async () => {
    const tokens = await analyser.tokenize('二三人は四五日');
    expect(tokens.filter((token) => token.isWord).map((token) => token.parts)).toEqual([['二', '三', '人'], undefined, ['四', '五', '日']]);
  });

  it('reads a number and its counter with the sound changes between them (language check of 7 Dec: 一匹 was いちひき)', () => {
    const reading = (text: string) => words(text)[0]?.reading;
    const cases: [string, string | undefined][] = [
      ['一人', 'ひとり'],
      ['二人', 'ふたり'],
      ['四人', 'よにん'],
      ['二三人', 'にさんにん'],
      ['一匹', 'いっぴき'],
      ['三匹', 'さんびき'],
      ['一本', 'いっぽん'],
      ['六本', 'ろっぽん'],
      ['百本', 'ひゃっぽん'],
      ['何本', 'なんぼん'],
      ['一分', 'いっぷん'],
      ['三分', 'さんぷん'],
      ['十回', 'じゅっかい'],
      ['八個', 'はっこ'],
      ['一冊', 'いっさつ'],
      ['三階', 'さんがい'],
      ['一枚', 'いちまい'],
      ['二三年', 'にさんねん'],
      ['四本', 'よんほん'],
      ['四分', 'よんぷん'],
      ['三百', 'さんびゃく'],
      ['六百', 'ろっぴゃく'],
      ['八千', 'はっせん'],
      ['一日', undefined],
    ];
    expect(cases.map(([text]) => [text, reading(text)])).toEqual(cases);
  });

  it('does not take a dash drawn with long-vowel marks (ーー) for a word', () => {
    expect(words('る。ーー尤も今日は').map((t) => t.text)).not.toContain('ーー');
  });

  it('reads the word after a drawn dash whole, as after a printed one (尤も, not 尤 + も)', () => {
    expect(summary('来るのである。ーー尤も今日は')).toEqual(summary('来るのである。――尤も今日は'));
    expect(words('ーー尤も今日は').map((t) => t.text)).toEqual(['尤も', '今日', 'は']);
    // Marks after kana are a long vowel, not a dash.
    expect(words('ゴーール').map((t) => t.text).join('')).toBe('ゴーール');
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

  it('keeps everyday words written in hiragana whole where IPADIC cut them (round 16)', () => {
    // とちゅう was とち "to flub" + ゅう, うしろ was うし + ろ "furnace", ぶきみ was ぶ + きみ "you".
    expect(summary('これからでは、とちゅうで夜になってしまいます。')).toContainEqual(['とちゅう', 'とちゅう']);
    expect(summary('じきうしろに、犬が一ぴきついてきています。')).toContainEqual(['うしろ', 'うしろ']);
    const eerie = words('ぶきみななりに、ぐんぐん歩きました。');
    expect(eerie.map((t) => t.text).slice(0, 2)).toEqual(['ぶきみ', 'な']);
    expect(eerie[0]?.wordClass).toBe('Adjective');
  });

  it('does not take a verb, an adjective or a particle for a listed kana word they happen to spell', () => {
    // たいてい "usually", ないよう 内容, こうき 好機, いこう 意向 are listed.
    expect(words('おばあさんは、ふろをたいていました。').map((t) => t.text)).toContain('たいていました');
    expect(words('ついぞ見たこともないような花').map((t) => t.text)).not.toContain('ないよう');
    expect(words('それからこうきたから').map((t) => t.text)).not.toContain('こうき');
    expect(words('ちょうちんをかりていこうと思いました。').map((t) => t.text)).not.toContain('いこう');
  });

  it('handles a long text in time that grows with its length, not faster', () => {
    // Clock time on a busy machine says little; how the time grows with the text does. Ten times the text takes
    // about ten times as long when each character is looked at a fixed number of times, and about a hundred times
    // as long if each is compared with the rest. The fastest of three runs leaves out pauses from other work.
    const sentence = 'ハリーはきっぱりと自分に言い聞かせた。それでもまだ目を開けなかった。 ';
    const text = (length: number) => sentence.repeat(Math.ceil(length / sentence.length));
    const fastest = (input: string) => {
      let best = Infinity;
      for (let run = 0; run < 3; run++) {
        const started = performance.now();
        expect(analyser.tokenize(input).map((t) => t.text).join('')).toBe(input);
        best = Math.min(best, performance.now() - started);
      }
      return best;
    };
    const short = fastest(text(2000));
    const long = fastest(text(20000));
    expect(long / short).toBeLessThan(30);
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
    expect(token).toEqual({ text: 'ABC', isWord: true, lemma: 'abc', wordClass: 'Noun' });
  });
});
