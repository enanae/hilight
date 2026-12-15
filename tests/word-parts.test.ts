// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { familyOf, type RootsData, type SyllablesData } from '../src/families/families';
import { familyHanja, familyParts, plainMeaning, sharedSyllable, wordParts } from '../src/families/word-parts';

// Real entries of the family files (8 Dec), the ones the walkthrough's readers met.
const german: RootsData = {
  format: 1,
  kind: 'roots',
  words: {
    Schlafzimmer: { g: 'bedroom , bedchamber', p: ['Schlaf', 'Zimmer'] },
    Schlaf: { g: 'sleep' },
    Zimmer: { g: 'room' },
    Bienenstock: { g: 'hive, beehive', p: ['Biene', '-n-', 'Stock'] },
    Biene: { g: 'bee' },
    Stock: { g: 'stick' },
    Bilderbuch: { g: 'picture book', p: ['Bild', '-er-', 'Buch'] },
    Bild: { g: 'digital photograph' },
    Buch: { g: 'book' },
    jetzt: { g: 'now', p: ['je', 'zu'] },
    je: { g: 'ever' },
    zu: { g: 'to' },
    unglaublich: { g: 'unbelievable, incredible', p: ['un', 'glauben', 'lich'] },
    glauben: { g: 'to believe' },
    Schlüsselbund: { g: 'key ring', p: ['Schlüssel', 'Bund'] },
    Schlüssel: { g: 'key' },
    Bund: { g: 'alliance, bundle, federation' },
  },
  families: {},
  roots: {},
  stems: {},
  affixes: { 'un-': 'not', '-lich': 'Used to form adjectives' },
};

const norwegian: RootsData = {
  format: 1,
  kind: 'roots',
  words: {
    noensinne: { g: 'ever, at any time', p: ['noen', 'sinne'] },
    noen: { g: 'somebody' },
    sinne: { g: 'anger' },
    derfor: { g: 'therefore', p: ['der', 'for'] },
    der: { g: 'there' },
    for: { g: 'too' },
    kjøkkenhage: { g: 'a vegetable garden', p: ['kjøkken', 'hage'] },
    kjøkken: { g: 'kitchen' },
    hage: { g: 'garden' },
    beholde: { g: 'to keep, retain', p: ['be-', 'holde'] },
    barnebarn: { g: 'a grandchild', p: ['barn', '-e-', 'barn'] },
    barn: { g: 'child' },
    holde: { g: 'to hold' },
  },
  families: {},
  roots: {},
  stems: {},
  affixes: { 'be-': 'to pray' },
};

describe("a word part's plain meaning", () => {
  it('keeps the first of at most two senses, without its article', () => {
    expect(plainMeaning('A torch, a flashlight', 'Lampe')).toBe('torch');
  });
  it('gives none for grammar talk, a repeated part, many senses or a long gloss', () => {
    expect(plainMeaning('Used to form adjectives from verbs', '-lich')).toBeNull();
    expect(plainMeaning('Regular construction of comparative', '-are')).toBeNull();
    expect(plainMeaning('re-', 're-')).toBeNull();
    expect(plainMeaning('alliance, bundle, federation', 'Bund')).toBeNull();
    expect(plainMeaning('a person who is very good at running fast', 'x')).toBeNull();
  });
});

describe("a word's parts", () => {
  it('splits a compound into its words, each with its meaning, when one fits the whole word', () => {
    expect(wordParts(german, 'schlafzimmer', 'de')).toEqual([
      { text: 'Schlaf', meaning: 'sleep' },
      { text: 'Zimmer', meaning: 'room' },
    ]);
    expect(wordParts(norwegian, 'kjøkkenhage', 'nb')).toEqual([
      { text: 'kjøkken', meaning: 'kitchen' },
      { text: 'hage', meaning: 'garden' },
    ]);
  });
  it('never shows joining letters on their own', () => {
    expect(wordParts(norwegian, 'barnebarn', 'nb')).toEqual([
      { text: 'barn', meaning: 'child' },
      { text: 'barn', meaning: 'child' },
    ]);
  });
  it("drops a short part's meaning that doesn't fit the word (Stock is not a stick in Bienenstock)", () => {
    expect(wordParts(german, 'Bienenstock', 'de')).toBeNull();
  });
  it("drops a meaning of several words that doesn't fit the word (Bild is not a digital photograph here)", () => {
    expect(wordParts(german, 'Bilderbuch', 'de')).toBeNull();
  });
  it("gives no parts when they can't be seen in the word (jetzt is not je + zu)", () => {
    expect(wordParts(german, 'jetzt', 'de')).toBeNull();
  });
  it("gives no parts when no part's meaning fits the word (noensinne is not somebody + anger)", () => {
    expect(wordParts(norwegian, 'noensinne', 'nb')).toBeNull();
  });
  it('drops the meaning of a short part that does not fit (for "too" in derfor)', () => {
    expect(wordParts(norwegian, 'derfor', 'nb')).toBeNull();
  });
  it("takes a prefix's or ending's meaning from the hand-checked list, never the dictionary's notes", () => {
    expect(wordParts(german, 'unglaublich', 'de')).toEqual([
      { text: 'un-', meaning: 'not' },
      { text: 'glauben', meaning: 'to believe' },
      { text: '-lich', meaning: null },
    ]);
    expect(wordParts(norwegian, 'beholde', 'nb')).toBeNull();
  });
  it('gives no parts when fewer than two have a meaning', () => {
    expect(wordParts(german, 'Schlüsselbund', 'de')).toBeNull();
    expect(wordParts(german, 'Schlaf', 'de')).toBeNull();
  });
});

describe("a Sino-Korean word's shared syllable", () => {
  const korean: SyllablesData = {
    format: 1,
    kind: 'syllables',
    words: { 미술관: { g: 'art museum, art gallery', h: '美術館' }, 도서관: { g: 'library', h: '圖書館' }, 박물관: { g: 'museum', h: '博物館' }, 미인: { g: 'beauty', h: '美人' }, 미술관답다: { g: 'like an art museum', h: '美術館답다' } },
    syllables: { 관館: ['박물관', '도서관', '미술관'], 미美: ['미술관', '미인'] },
    hanja: { 館: ['관', 'hotel, inn, public building'] },
  };
  it("is the first syllable the reader has another word with, with that word's definition", () => {
    expect(sharedSyllable(korean, '미술관', (w) => w === '도서관')).toEqual({ syllable: '관', hanja: '館', example: '도서관', exampleMeaning: 'library' });
    expect(sharedSyllable(korean, '미술관', (w) => w === '미인' || w === '도서관')).toEqual({ syllable: '미', hanja: '美', example: '미인', exampleMeaning: 'beauty' });
  });
  it("is none while the reader has no such word: the file's own choice is as often a rare word", () => {
    expect(sharedSyllable(korean, '미술관', () => false)).toBeNull();
  });
  it('is none for a word without hanja', () => {
    expect(sharedSyllable(korean, '구름', () => true)).toBeNull();
  });
  it("gives a word's hanja from the file, and each syllable on the Family tab with the reader's word that shares it", () => {
    expect(familyHanja(korean, '도서관')).toBe('圖書館');
    expect(familyParts(korean, '미술관', false, 'ko', (w) => w === '도서관')?.map((part) => [part.text, part.under, part.family !== null])).toEqual([
      ['미', null, true],
      ['술', null, false],
      ['관', '도서관 library', true],
    ]);
    expect(familyParts(korean, '미술관', true, 'ko', (w) => w === '도서관')?.[2]?.under).toBe('館 · 도서관 library');
  });
  it('offers only the syllables written in Hanja of a word written partly in Hanja', () => {
    expect(familyParts(korean, '미술관답다', false, 'ko')?.map((part) => part.text)).toEqual(['미', '술', '관']);
  });
});

describe('an ending grows the family of the words made with it (Ane, 11 Dec 2026: -løs under lydløst was greyed out)', () => {
  const data: RootsData = {
    format: 1,
    kind: 'roots',
    words: {
      lydløs: { g: 'noiseless, silent, soundless', p: ['lyd', '-løs'] },
      håpløs: { g: 'hopeless', p: ['håp', '-løs'] },
      arbeidsløs: { g: 'unemployed', p: ['arbeid', '-s-', '-løs'] },
      lyd: { g: 'sound' },
      lydbånd: { g: 'an audio tape', p: ['lyd', 'bånd'] },
      bånd: { g: 'band' },
      håp: { g: 'hope' },
    },
    families: { lyd: ['lydløs', 'lydbånd'] },
    roots: { lydløs: 'lyd', lydbånd: 'lyd' },
    stems: {},
    affixes: { '-løs': 'Used to form adjectives from nouns…' },
  };

  it('offers -løs as a part that can be chosen', () => {
    const parts = familyParts(data, 'lydløs', false, 'nb');
    expect(parts?.map((part) => [part.text, part.family?.key ?? null])).toEqual([
      ['lyd', 'lyd'],
      ['-løs', '-løs'],
    ]);
  });

  it('gives the words made with -løs', () => {
    const family = familyOf(data, 'lydløs', '-løs');
    expect(family?.key).toBe('-løs');
    expect(family?.shared).toBe('løs');
    expect(family?.relatives.map((r) => r.word)).toEqual(['håpløs', 'arbeidsløs']);
  });
});
