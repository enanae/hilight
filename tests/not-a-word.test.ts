// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { longerCandidates, offersNotAWord } from '../src/app/components/sort/not-a-word';

describe('Not a word (SP11)', () => {
  it('is offered for languages written without spaces only', () => {
    expect(offersNotAWord('zh')).toBe(true);
    expect(offersNotAWord('zh-Hant')).toBe(true);
    expect(offersNotAWord('ja')).toBe(true);
    expect(offersNotAWord('th')).toBe(true);
    expect(offersNotAWord('es')).toBe(false);
    expect(offersNotAWord('ko')).toBe(false);
  });

  it('looks only at words that touch it: where a space stands between, there is no longer word', () => {
    expect(longerCandidates('el ratón Pérez vino', 'ratón', 'es')).toEqual([]);
    expect(longerCandidates('el ratón vino', 'cola', 'es')).toEqual([]);
  });
});
