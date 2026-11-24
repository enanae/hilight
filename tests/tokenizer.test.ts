import { describe, expect, it } from 'vitest';
import { normalizeWord, splitSentences, tokenize, wordsOf } from '../src/text/tokenizer';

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

  it('keeps a French contraction with its apostrophe as one word', () => {
    expect(wordsOf("l'homme", 'fr')).toEqual(["l'homme"]);
    expect(wordsOf('l’homme', 'fr')).toEqual(['l’homme']);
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
});
