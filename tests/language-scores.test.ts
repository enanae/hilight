// @vitest-environment node
// Must 4.9: a language is in beta while its measured score falls short of the rule, and leaves beta once it passes.
import { describe, expect, it } from 'vitest';
import { LANGUAGES } from '../src/app/state';
import { isBeta, LANGUAGE_SCORES, LEAST_FIT, MOST_MISLEADING } from '../src/app/language-scores';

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
