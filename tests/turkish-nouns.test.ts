// @vitest-environment node
// Sprint 2 (15 Dec 2026): Turkish nouns, adjectives and postpositions with endings the table of forms does not list.
import { describe, expect, it } from 'vitest';
import { turkishNoun } from '../src/forms/turkish-nouns';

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

  it('is not read into a short word, or where the rest is no chain of endings', () => {
    expect(turkishNoun('evet', isWord)).toBeNull();
    expect(turkishNoun('duvarcı', isWord)).toBeNull();
    expect(turkishNoun('asude', isWord)).toBeNull();
  });
});
