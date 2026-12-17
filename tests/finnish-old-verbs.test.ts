// Older Finnish books' third person in -pi (lyöpi, voipi): the word is looked up as today's form (17 Dec 2026).
import { describe, expect, it } from 'vitest';
import { fallbackForms } from '../src/dictionary/fallback-forms';

describe('Finnish third person in -pi', () => {
  it('drops -pi after a long vowel or a diphthong', () => {
    expect(fallbackForms('fi', 'lyöpi')).toContain('lyö');
    expect(fallbackForms('fi', 'voipi')).toContain('voi');
    expect(fallbackForms('fi', 'saapi')).toContain('saa');
    expect(fallbackForms('fi', 'tuleepi')).toContain('tulee');
  });

  it('doubles a single last vowel', () => {
    expect(fallbackForms('fi', 'menepi')[0]).toBe('menee');
  });

  it('leaves words in -pi after a consonant alone', () => {
    expect(fallbackForms('fi', 'lampi')).not.toContain('lam');
    expect(fallbackForms('fi', 'korpi')).not.toContain('kor');
  });
});
