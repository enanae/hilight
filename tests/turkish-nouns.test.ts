// @vitest-environment node
// Sprint 2 (15 Dec 2026): Turkish nouns, adjectives and postpositions with endings the table of forms does not list.
import { describe, expect, it } from 'vitest';
import { turkishNoun, turkishWordBeforeLastPart, wordListedFor } from '../src/forms/turkish-nouns';

const WORDS = new Set(['karşı', 'duvar', 'gibi', 'değil', 'yukarı', 'yargıç', 'müşterek', 'asfalt', 'deyim', 'ülke', 'resim', 'kabil', 'kitap', 'ev']);
const isWord = (word: string) => WORDS.has(word);

describe('a Turkish word with noun endings', () => {
  it('is read as its dictionary word', () => {
    expect(turkishNoun('karşısına', isWord)).toBe('karşı');
    expect(turkishNoun('duvardaki', isWord)).toBe('duvar');
    expect(turkishNoun('gibiydi', isWord)).toBe('gibi');
    expect(turkishNoun('değilse', isWord)).toBe('değil');
    expect(turkishNoun('yukarıdan', isWord)).toBe('yukarı');
    expect(turkishNoun('müştereklerde', isWord)).toBe('müşterek');
    expect(turkishNoun('asfalttan', isWord)).toBe('asfalt');
    expect(turkishNoun('deyimiyle', isWord)).toBe('deyim');
    expect(turkishNoun('ülkesidir', isWord)).toBe('ülke');
    expect(turkishNoun('resimdir', isWord)).toBe('resim');
    expect(turkishNoun('kabildir', isWord)).toBe('kabil');
  });

  it('finds the hard consonant a vowel ending softened', () => {
    expect(turkishNoun('yargıcının', isWord)).toBe('yargıç');
    expect(turkishNoun('kitabı', isWord)).toBe('kitap');
  });

  it('finds the vowel a word lost before an ending (26 Dec 2026)', () => {
    expect(turkishNoun('hacmini', (word) => word === 'hacim')).toBe('hacim');
    // Kızla is kız "girl" + with, no form of kızıl "red": the vowel is looked for only where no word is found without.
    expect(turkishNoun('kızla', (word) => ['kız', 'kızıl'].includes(word))).toBe('kız');
  });

  it('is not read into a short word, or where the rest is no chain of endings', () => {
    expect(turkishNoun('evet', isWord)).toBeNull();
    expect(turkishNoun('duvarcı', isWord)).toBeNull();
    expect(turkishNoun('asude', isWord)).toBeNull();
  });
});

describe('a word the table lists with one more part written onto it (26 Dec 2026)', () => {
  const listed: Record<string, string> = { altında: 'alt', altın: 'altın', dolar: 'dolar', gelecekte: 'gelecek', yolu: 'yol', olay: 'olay', ola: 'olmak', gerile: 'geri', uzak: 'uzak', kaz: 'kaz', gelişme: 'gelişme', geliş: 'geliş' };
  const verbs = new Set(['geliş', 'gerile', 'kaldır', 'sal']);
  const known = { wordOf: (word: string) => listed[word] ?? null, isWord: (word: string) => listed[word] === word, isVerbStem: (stem: string) => verbs.has(stem) };
  const read = (spelling: string) => turkishWordBeforeLastPart(spelling, known);

  it('is that word: "is", "was", "the one", "with"', () => {
    expect(read('altındaydı')).toBe('alt');
    expect(read('dolardır')).toBe('dolar');
    expect(read('dolardı')).toBe('dolar');
    expect(read('gelecekteki')).toBe('gelecek');
    expect(read('yoluyla')).toBe('yol');
    expect(read('uzaktı')).toBe('uzak');
  });

  it('is left to the verb where the ending is a verb\'s', () => {
    expect(read('gelişti')).toBeNull();
    expect(read('kaldır')).toBeNull();
    expect(read('saldı')).toBeNull();
  });

  it('is left to the verb after a past that is a noun too: piştiyse is "if it cooked", kartıysa "if it is his card"', () => {
    const words = { pişti: 'pişti', kart: 'kart', kartı: 'kart' } as Record<string, string>;
    const knownWords = {
      wordOf: (word: string) => words[word] ?? null,
      isWord: (word: string) => words[word] === word,
      isVerbStem: (stem: string) => ['piş', 'kar'].includes(stem),
    };
    expect(turkishWordBeforeLastPart('piştiyse', knownWords)).toBeNull();
    expect(turkishWordBeforeLastPart('kartıysa', knownWords)).toBe('kart');
  });

  it('keeps a y that is the word\'s own: olayla is olay "event" + with', () => {
    expect(read('olayla')).toBe('olay');
  });

  it('is the shorter word for a listed spelling with a longer ending, and itself with one letter', () => {
    expect(wordListedFor('parası', ['para', 'parası'], true)).toBe('para');
    expect(wordListedFor('deve', ['dev', 'deve'], true)).toBe('deve');
    expect(wordListedFor('ermiş', ['ermek', 'ermiş'], true)).toBe('ermek');
    expect(wordListedFor('altında', ['alt'], false)).toBe('alt');
    expect(wordListedFor('stok', [], true)).toBe('stok');
    expect(wordListedFor('stok', null, false)).toBeNull();
  });
});
