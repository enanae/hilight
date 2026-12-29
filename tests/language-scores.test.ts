// @vitest-environment node
// Must 4.9: a language is in beta while its measured score falls short of the rule, and leaves beta once it passes.
import { describe, expect, it } from 'vitest';
import { LANGUAGES } from '../src/app/state';
import {
  hasPhraseHelp,
  isBeta,
  LANGUAGE_SCORES,
  LEAST_FIT,
  LEAST_PHRASES_RIGHT,
  MOST_MISLEADING,
  MOST_PHRASES_MISLEADING,
  MOST_PHRASES_MISSED,
  PHRASE_HELP_SCORES,
} from '../src/app/language-scores';

describe('which languages are in beta', () => {
  it('follows the rule: enough definitions fit and few mislead', () => {
    for (const [code, score] of Object.entries(LANGUAGE_SCORES)) {
      expect(isBeta(code), code).toBe(score.fit < LEAST_FIT || score.misleading > MOST_MISLEADING);
    }
  });

  it('has a measured score for every language the app reads', () => {
    for (const { code } of LANGUAGES) expect(LANGUAGE_SCORES[code], code).toBeDefined();
  });

  it('puts a language never measured in beta', () => {
    expect(isBeta('xx')).toBe(true);
  });
});

describe('which languages are promised expression and grammar help', () => {
  it('follows the rule: marks are right, few mislead, few are missed, and grammar patterns exist', () => {
    for (const [code, score] of Object.entries(PHRASE_HELP_SCORES)) {
      const passes = score.grammar && score.right >= LEAST_PHRASES_RIGHT && score.misleading <= MOST_PHRASES_MISLEADING && score.missed <= MOST_PHRASES_MISSED;
      expect(hasPhraseHelp(code), code).toBe(passes && !isBeta(code));
    }
  });

  it('promises it only where it was measured', () => {
    expect(hasPhraseHelp('xx')).toBe(false);
  });

  it('promises it today in the fifteen languages that pass', () => {
    expect(Object.keys(PHRASE_HELP_SCORES).filter(hasPhraseHelp)).toEqual([
      ...['en', 'es', 'de', 'it', 'pt', 'ko', 'ar', 'ru', 'hi', 'th', 'vi', 'id', 'nl', 'da', 'fi'],
    ]);
  });
});
