import { describe, expect, it } from 'vitest';
import { compoundSplits } from '../src/dictionary/compounds';

/** The splits as "first+head" for every head offered. */
const read = (language: string, word: string) => compoundSplits(language, word).flatMap(({ first, heads }) => heads.map((head) => `${first}+${head}`));

describe('compound splits that are inflection, not compounds', () => {
  // Doubling before an ending (rem|mene) and the ending alone (remm|ene) must not be offered.
  for (const word of ['remmene', 'kattene', 'bussene', 'hattene', 'toppene', 'guttene', 'kammene']) {
    it(`${word} has no split`, () => {
      expect(read('nb', word)).toEqual([]);
    });
  }

  for (const word of ['katten', 'bussen', 'kammen']) {
    it(`${word} has no split`, () => {
      expect(read('nb', word)).toEqual([]);
    });
  }

  it('also holds in Danish and German', () => {
    expect(read('da', 'kattene')).toEqual([]);
    expect(read('de', 'Betten')).toEqual([]);
  });
});

describe('real compounds joined at a doubled consonant still split', () => {
  const cases: [string, string, string, string][] = [
    ['de', 'Fahrrad', 'Fahr', 'Rad'],
    ['de', 'Wasserrohr', 'Wasser', 'Rohr'],
    ['de', 'Kellerraum', 'Keller', 'Raum'],
    ['de', 'Betttuch', 'Bett', 'Tuch'],
    ['nb', 'sommerregn', 'sommer', 'regn'],
    ['nb', 'vinterregn', 'vinter', 'regn'],
    ['nb', 'sykkelløp', 'sykkel', 'løp'],
    ['da', 'vinterregn', 'vinter', 'regn'],
    ['sv', 'sommarregn', 'sommar', 'regn'],
  ];
  for (const [language, word, first, head] of cases) {
    it(`${word} -> ${first} + ${head}`, () => {
      expect(read(language, word)).toContain(`${first}+${head}`);
    });
  }
});

describe('real compounds still split', () => {
  const cases: [string, string, string, string][] = [
    ['nb', 'krigsakademi', 'krig', 'akademi'],
    ['nb', 'ormesjel', 'orm', 'sjel'],
    ['nb', 'førsteåring', 'første', 'åring'],
    ['nb', 'skolebok', 'skole', 'bok'],
    ['nb', 'sykehus', 'syke', 'hus'],
    ['nb', 'jernbane', 'jern', 'bane'],
    ['nb', 'fjelltopp', 'fjell', 'topp'],
    ['nb', 'nattbord', 'natt', 'bord'],
    ['nb', 'krigsskip', 'krig', 'skip'],
    ['de', 'Haustür', 'Haus', 'Tür'],
    ['de', 'Handschuh', 'Hand', 'Schuh'],
    ['de', 'Schifffahrt', 'Schiff', 'Fahrt'],
    ['de', 'Modalkategorie', 'Modal', 'Kategorie'],
  ];
  for (const [language, word, first, head] of cases) {
    it(`${word} -> ${first} + ${head}`, () => {
      expect(read(language, word)).toContain(`${first}+${head}`);
    });
  }

  it('lerretsryggsekk splits after the first part', () => {
    expect(read('nb', 'lerretsryggsekk')).toContain('lerret+ryggsekk');
  });

  it('burs + dag may split either way', () => {
    expect(() => read('nb', 'bursdag')).not.toThrow();
  });
});
