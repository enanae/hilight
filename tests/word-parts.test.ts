import { describe, expect, it } from 'vitest';
import type { RootsData, SyllablesData } from '../src/families/families';
import { plainMeaning, sharedSyllable, wordParts } from '../src/families/word-parts';

const roots: RootsData = {
  format: 1,
  kind: 'roots',
  words: {
    Taschenlampe: { g: 'torch, flashlight', p: ['Tasche', 'Lampe'] },
    Tasche: { g: 'bag' },
    Lampe: { g: 'lamp, light' },
    Schlüsselbund: { p: ['Schlüssel', 'Bund'] },
    Schlüssel: { g: 'key' },
    Bund: { g: 'alliance, bundle, federation' },
    unglaublich: { p: ['un', 'glauben', 'lich'] },
    glauben: { g: 'to believe' },
    rehacer: { p: ['re', 'hacer'] },
    hacer: { g: 'to do' },
    liquidement: { p: ['liquide', 'ment'] },
    liquide: { g: 'liquid' },
  },
  families: {},
  roots: {},
  stems: {},
  affixes: { 'un-': 'not', '-lich': 'Used to form adjectives', 're-': 're-', '-ment': 'Forms adverbs' },
};

describe('a word part\'s plain meaning', () => {
  it('keeps the first of at most two senses, without its article', () => {
    expect(plainMeaning('A torch, a flashlight', 'Lampe')).toBe('torch');
  });
  it('gives none for grammar talk, a repeated part, many senses or a long gloss', () => {
    expect(plainMeaning('Used to form adjectives from verbs', '-lich')).toBeNull();
    expect(plainMeaning('indicates membership or status', '-ar')).toBeNull();
    expect(plainMeaning('re-', 're-')).toBeNull();
    expect(plainMeaning('alliance, bundle, federation', 'Bund')).toBeNull();
    expect(plainMeaning('a person who is very good at running fast', 'x')).toBeNull();
  });
});

describe('a word\'s parts', () => {
  it('splits a compound into its words, each with its meaning', () => {
    expect(wordParts(roots, 'Taschenlampe')).toEqual([
      { text: 'Tasche', meaning: 'bag' },
      { text: 'Lampe', meaning: 'lamp' },
    ]);
  });
  it('names a prefix or suffix as one, with a meaning only where it is plain', () => {
    expect(wordParts(roots, 'unglaublich')).toEqual([
      { text: 'un-', meaning: 'not' },
      { text: 'glauben', meaning: 'to believe' },
      { text: '-lich', meaning: null },
    ]);
  });
  it('gives no parts when fewer than two have a meaning', () => {
    expect(wordParts(roots, 'Schlüsselbund')).toBeNull();
    expect(wordParts(roots, 'rehacer')).toBeNull();
    expect(wordParts(roots, 'liquidement')).toBeNull();
    expect(wordParts(roots, 'Tasche')).toBeNull();
  });
});

describe('a Sino-Korean word\'s shared syllable', () => {
  const korean: SyllablesData = {
    format: 1,
    kind: 'syllables',
    words: { 미술관: { h: '美術館' }, 도서관: { h: '圖書館' }, 미인: { h: '美人' } },
    syllables: { 관館: ['도서관', '미술관', '박물관'], 미美: ['미술관', '미인'] },
    hanja: { 館: ['관', 'hotel, inn, public building'] },
  };
  it('is the first syllable the reader has another word with, with that word', () => {
    expect(sharedSyllable(korean, '미술관', (w) => w === '도서관')).toEqual({ syllable: '관', hanja: '館', example: '도서관' });
    expect(sharedSyllable(korean, '미술관', (w) => w === '미인' || w === '도서관')).toEqual({ syllable: '미', hanja: '美', example: '미인' });
  });
  it('is none when the reader has no such word, or the word has no hanja', () => {
    expect(sharedSyllable(korean, '미술관', () => false)).toBeNull();
    expect(sharedSyllable(korean, '구름', () => true)).toBeNull();
  });
});
