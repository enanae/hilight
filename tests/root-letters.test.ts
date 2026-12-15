// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { fitsRoot, rootLetterPlaces, rootLetters } from '../src/families/root-letters';

/** The letters found at the places, as one string. */
const found = (word: string, root: string) => rootLetterPlaces(word, root)?.map((at) => word.charAt(at)).join('') ?? null;

describe("an Arabic root's letters in a word (WF5)", () => {
  it('finds them between the letters a pattern adds, past the vowel marks', () => {
    expect(rootLetters('ك ت ب')).toEqual(['ك', 'ت', 'ب']);
    expect(rootLetterPlaces('مَكْتَبَة', 'ك ت ب')).toEqual([2, 4, 6]);
    expect(found('استكتب', 'ك ت ب')).toBe('كتب');
  });

  it('takes the tightest of several ways, with the most letters', () => {
    // The first م of مملكة is the pattern's.
    expect(rootLetterPlaces('مملكة', 'م ل ك')).toEqual([1, 2, 3]);
    expect(found('أكل', 'ء ك ل')).toBe('أكل');
  });

  it('lets a weak letter, a hamza or a doubled letter be written otherwise or not at all', () => {
    expect(found('قال', 'ق و ل')).toBe('قال');
    expect(found('صلة', 'و ص ل')).toBe('صل');
    expect(found('كل', 'ء ك ل')).toBe('كل');
    expect(found('مد', 'م د د')).toBe('مد');
  });

  it('finds none where a letter that must be there is missing', () => {
    expect(rootLetterPlaces('بيت', 'ك ت ب')).toBeNull();
    expect(fitsRoot('كتب', 'ك ت ب')).toBe(true);
    expect(fitsRoot('كبت', 'ك ت ب')).toBe(false);
  });
});
