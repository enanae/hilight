// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { phrasesOfSense, senseOutsideItsPhrase } from '../src/app/phrase-senses';

describe('senses a dictionary gives only inside a phrase (round 13, 15 Dec 2026)', () => {
  it('reads the phrases a sense names', () => {
    expect(phrasesOfSense('in the phrase bakke op: to back (up), to support')).toEqual([['bakke', 'op']]);
    expect(phrasesOfSense('in the expressions lade som om (“to pretend”) and lade til (“to seem”)')).toEqual([
      ['lade', 'som', 'om'],
      ['lade', 'til'],
    ]);
    expect(phrasesOfSense('to back up, to reverse')).toBeNull();
  });

  it('is outside its phrase where the phrase\'s other words are missing', () => {
    expect(senseOutsideItsPhrase('in the phrase bakke op: to back (up), to support', 'begge to er bakket ud igen', 'bakket')).toBe(true);
    expect(senseOutsideItsPhrase('in the phrase bakke op: to back (up), to support', 'de har bakket ham op', 'bakket')).toBe(false);
    expect(senseOutsideItsPhrase('hill, rise, slope', 'begge to er bakket ud igen', 'bakket')).toBe(false);
  });
});
