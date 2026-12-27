// @vitest-environment node
import { afterEach, describe, expect, it } from 'vitest';
import {
  hasAnalyser,
  normalizeWord,
  sentenceBounds,
  setAnalyser,
  tokenize,
  wordKey,
  wordsOf,
  type Analyser,
} from '../src/text/tokenizer';
import { splitSentences } from './support/split-sentences';

describe('tokenize', () => {
  it('separates words from spaces and punctuation', () => {
    expect(tokenize('Hello, world!', 'en')).toEqual([
      { text: 'Hello', isWord: true },
      { text: ',', isWord: false },
      { text: ' ', isWord: false },
      { text: 'world', isWord: true },
      { text: '!', isWord: false },
    ]);
  });

  it('keeps the original text intact when the tokens are joined', () => {
    const text = 'Il a dit: « l’homme est là ». Ça va?';
    expect(tokenize(text, 'fr').map((t) => t.text).join('')).toBe(text);
  });

  it('splits an elided article or pronoun from a French, Italian or Catalan word', () => {
    expect(wordsOf("l'homme qu'il n'aime", 'fr')).toEqual(['homme', 'il', 'aime']);
    expect(wordsOf('l’homme', 'fr')).toEqual(['homme']);
    expect(wordsOf("dell'arte", 'it')).toEqual(['arte']);
    expect(tokenize("L'eau", 'fr').map((t) => t.text)).toEqual(["L'", 'eau']);
  });

  it('does not count the French "t" between a verb and its pronoun as a word', () => {
    expect(wordsOf('A-t-il dit ? Va-t-on ? Viens-tu ?', 'fr')).toEqual(['a', 'il', 'dit', 'va', 'on', 'viens', 'tu']);
    expect(tokenize('a-t-il', 'fr').map((t) => t.text).join('')).toBe('a-t-il');
  });

  it('keeps a Russian word with a hyphen inside it whole, its pieces kept as its parts, but not across a dash or a line break', () => {
    expect(wordsOf('Жила-была семья. Кто-то шёл по-русски — из-за дома, брата-птицу.', 'ru')).toEqual(['жила-была', 'семья', 'кто-то', 'шёл', 'по-русски', 'из-за', 'дома', 'брата-птицу']);
    expect(tokenize('Кто-то', 'ru')[0]?.parts).toEqual(['кто', 'то']);
    expect(tokenize('кое-кто-нибудь', 'ru')[0]?.parts).toEqual(['кое', 'кто', 'нибудь']);
    expect(wordsOf('слово -\nдругое, мать- и мачеха', 'ru')).toEqual(['слово', 'другое', 'мать', 'и', 'мачеха']);
    // Other languages as before.
    expect(wordsOf('well-known', 'en')).toEqual(['well', 'known']);
  });

  it('keeps words whose apostrophe is not an elision, and other languages, whole', () => {
    expect(wordsOf("aujourd'hui quelqu'un", 'fr')).toEqual(["aujourd'hui", "quelqu'un"]);
    expect(wordsOf("don't", 'en')).toEqual(["don't"]);
  });

  it("keeps Dutch 't, 's and 'n whole with their apostrophe, not as the letters t, s and n", () => {
    // Keys have the straight apostrophe, however it was printed (src/text/apostrophes.ts).
    expect(wordsOf("'s Morgens zei ze 't niet, en ’s avonds was 't 'n feest.", 'nl')).toEqual(["'s", 'morgens', 'zei', 'ze', "'t", 'niet', 'en', "'s", 'avonds', 'was', "'t", "'n", 'feest']);
    expect(wordsOf("„'k Weet het,” zei hij (’t was laat).", 'nl')).toEqual(["'k", 'weet', 'het', 'zei', 'hij', "'t", 'was', 'laat']);
    const text = "Hij zei: 't Is ’s nachts.";
    expect(tokenize(text, 'nl').map((t) => t.text).join('')).toBe(text);
  });

  it("leaves Dutch words with an apostrophe inside them, and other languages, as they were", () => {
    expect(wordsOf("auto's, zo'n en z'n", 'nl')).toEqual(["auto's", "zo'n", 'en', "z'n"]);
    expect(wordsOf("'t", 'en')).toEqual(['t']);
  });

  it('does not count numbers as words', () => {
    expect(wordsOf('In 1996, 4.2 km and the 3rd of 12', 'en')).toEqual(['in', 'km', 'and', 'the', '3rd', 'of']);
  });

  it('finds words in text written without spaces', () => {
    const words = wordsOf('我喜欢学习中文', 'zh');
    expect(words.length).toBeGreaterThan(1);
    expect(words.join('')).toBe('我喜欢学习中文');
  });

  it('falls back to a generic locale for an invalid language tag', () => {
    expect(tokenize('one two', 'not a locale!').filter((t) => t.isWord).map((t) => t.text)).toEqual(['one', 'two']);
  });
});

describe('normalizeWord', () => {
  it('lower-cases and trims', () => {
    expect(normalizeWord('  Hello ', 'en')).toBe('hello');
  });

  it('composes decomposed characters (NFC)', () => {
    const decomposed = 'é';
    expect(normalizeWord(decomposed, 'fr')).toBe('é');
  });

  it('lower-cases dotted capital I to i in Turkish', () => {
    expect(normalizeWord('İstanbul', 'tr')).toBe('istanbul');
    expect(normalizeWord('I', 'tr')).toBe('ı');
    expect(normalizeWord('I', 'en')).toBe('i');
  });
});

describe('wordsOf', () => {
  it('returns normalised words in order, with repeats', () => {
    expect(wordsOf('The cat saw the Cat.', 'en')).toEqual(['the', 'cat', 'saw', 'the', 'cat']);
  });

  it('returns nothing for text without words', () => {
    expect(wordsOf(' ... \n ', 'en')).toEqual([]);
  });
});

describe('splitSentences', () => {
  it('splits on sentence ends and trims', () => {
    expect(splitSentences('First one. Second one?  Third!', 'en')).toEqual(['First one.', 'Second one?', 'Third!']);
  });

  it('splits Japanese on the ideographic full stop', () => {
    expect(splitSentences('今日は晴れです。明日は雨です。', 'ja')).toEqual(['今日は晴れです。', '明日は雨です。']);
  });

  it('drops empty results', () => {
    expect(splitSentences('   ', 'en')).toEqual([]);
  });

  it('ends a Thai sentence at a space, as Thai writes no full stop', () => {
    // "This morning I went to the market. Mother bought fish and vegetables. We cooked dinner together."
    const paragraph = 'เช้านี้ฉันไปตลาด แม่ซื้อปลากับผัก เราทำอาหารเย็นด้วยกัน';
    expect(splitSentences(paragraph, 'th')).toEqual(['เช้านี้ฉันไปตลาด', 'แม่ซื้อปลากับผัก', 'เราทำอาหารเย็นด้วยกัน']);
    const bounds = sentenceBounds(paragraph, 'th');
    expect(bounds.map(({ start, end }) => paragraph.slice(start, end)).join('')).toBe(paragraph);
    expect(paragraph.slice(bounds[0]!.start, bounds[0]!.end)).toBe('เช้านี้ฉันไปตลาด ');
  });

  it('does not end a Thai sentence at a space beside a number or a word in another script', () => {
    // "In the year 2024 he read Harry Potter."
    expect(splitSentences('ในปี 2024 เขาอ่าน Harry Potter จบแล้ว', 'th')).toEqual(['ในปี 2024 เขาอ่าน Harry Potter จบแล้ว']);
  });

  it('keeps spaces inside sentences in other languages', () => {
    expect(splitSentences('Mẹ mua cá và rau', 'vi')).toEqual(['Mẹ mua cá và rau']);
  });

  it('reads a line break in the source text as a space, not as the end of a sentence', () => {
    // Project Gutenberg's books break their lines every few words inside a paragraph.
    expect(splitSentences('Antojósele al rey Buby\nacompañarle en aquella expedición,\r\ny así se lo pidió. Quedóse éste pensativo.', 'es')).toEqual([
      'Antojósele al rey Buby\nacompañarle en aquella expedición,\r\ny así se lo pidió.',
      'Quedóse éste pensativo.',
    ]);
  });

  it('does not end a sentence at a title before a name', () => {
    expect(splitSentences('Mr. and Mrs. Dursley were proud. Dr. Watson came in.', 'en')).toEqual(['Mr. and Mrs. Dursley were proud.', 'Dr. Watson came in.']);
    expect(splitSentences('La Sra. López llegó tarde. Nadie la vio.', 'es')).toEqual(['La Sra. López llegó tarde.', 'Nadie la vio.']);
  });

  it('still ends a sentence at a blank line', () => {
    expect(splitSentences('Capítulo primero\n\nEra una vez', 'es')).toEqual(['Capítulo primero', 'Era una vez']);
  });
});

describe('analysers', () => {
  // Splits on spaces; the word "went" has the dictionary form "go".
  const fake: Analyser = {
    tokenize: (text) =>
      text.split(/(\s+)/).filter(Boolean).map((part) =>
        /\s/.test(part)
          ? { text: part, isWord: false }
          : { text: part, isWord: true, lemma: part === 'went' ? 'go' : part.toLowerCase(), reading: 'r' },
      ),
  };
  afterEach(() => {
    setAnalyser('ja', null);
  });

  it('registers and removes an analyser per primary language subtag', () => {
    expect(hasAnalyser('ja')).toBe(false);
    setAnalyser('ja', fake);
    expect(hasAnalyser('ja')).toBe(true);
    expect(hasAnalyser('ja-JP')).toBe(true);
    expect(hasAnalyser('en')).toBe(false);
    setAnalyser('ja', null);
    expect(hasAnalyser('ja')).toBe(false);
  });

  it('is used only for its own language', () => {
    setAnalyser('ja', fake);
    expect(tokenize('Went home', 'ja-JP')).toEqual([
      { text: 'Went', isWord: true, lemma: 'went', reading: 'r' },
      { text: ' ', isWord: false },
      { text: 'home', isWord: true, lemma: 'home', reading: 'r' },
    ]);
    expect(tokenize('Went home', 'en')).toEqual([
      { text: 'Went', isWord: true },
      { text: ' ', isWord: false },
      { text: 'home', isWord: true },
    ]);
  });

  it('makes wordsOf return dictionary forms', () => {
    setAnalyser('ja', fake);
    expect(wordsOf('she went home', 'ja')).toEqual(['she', 'go', 'home']);
    expect(wordsOf('she went home', 'en')).toEqual(['she', 'went', 'home']);
  });

  it('goes back to the browser splitter when removed', () => {
    setAnalyser('ja', fake);
    setAnalyser('ja', null);
    expect(tokenize('今日は', 'ja').every((t) => t.lemma === undefined)).toBe(true);
  });
});

describe('wordKey', () => {
  it('is the lemma when there is one, else the normalised text', () => {
    expect(wordKey({ text: 'Went', isWord: true, lemma: 'go' }, 'en')).toBe('go');
    expect(wordKey({ text: ' Went', isWord: true }, 'en')).toBe('went');
    expect(wordKey({ text: 'I', isWord: true }, 'tr')).toBe('ı');
  });
});

describe('a reading printed in brackets after a Japanese word', () => {
  const wordsOf = (text: string) => tokenize(text, 'ja').filter((t) => t.isWord).map((t) => t.text);

  it('is not a word of the text', () => {
    expect(wordsOf('鴉の糞（くそ）が')).not.toContain('くそ');
    expect(wordsOf('大きな面皰（にきび）を')).not.toContain('にきび');
  });

  it('is only kana after a word with a kanji, between brackets', () => {
    expect(wordsOf('それ（あれ）だ')).toContain('あれ');
    expect(wordsOf('東京（とうきょう')).toContain('とう');
  });
});
