import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { setFormTable } from '../src/forms/registry';
import { isParticipleHere } from '../src/forms/past-or-participle';
import { isBeforeHindiSecondVerb, isHindiSecondVerb } from '../src/text/hindi-second-verb';

const FORMS: Record<string, string[]> = {
  सो: ['सोना'], भाग: ['भागना'], ले: ['लेना'], बता: ['बताना'], गया: ['जाना'], गए: ['जाना'], निकले: ['निकलना'], लिया: ['लेना'], पाया: ['पाना'],
};

describe('a Hindi verb that only adds to the verb before it (28 Dec 2026)', () => {
  beforeAll(() => setFormTable('hi', { size: { pairs: 1, lemmas: 1 }, family: () => 0, formsOf: () => [], candidates: (key: string) => FORMS[key] ?? null }));
  afterAll(() => setFormTable('hi', null));

  it.each([
    ['बच्चा सो ', 'गया'],
    ['वह बता नहीं ', 'पाया'],
    ['चोर भाग ', 'निकले'],
  ])('is one after a verb: %s%s', (before, word) => expect(isHindiSecondVerb(before, word)).toBe(true));

  it.each([
    ['वह बाज़ार ', 'गया'],
    ['उसने दौड़ में भाग ', 'लिया'], // took part
    ['वह उसे ले ', 'गया'], // took away
    ['', 'गया'],
  ])('keeps its own meaning elsewhere: %s%s', (before, word) => expect(isHindiSecondVerb(before, word)).toBe(false));

  it('tells the first verb from the noun spelled like it', () => {
    expect(isBeforeHindiSecondVerb('भाग', ' निकले।')).toBe(true);
    expect(isBeforeHindiSecondVerb('भाग', ' लिया।')).toBe(false);
    expect(isBeforeHindiSecondVerb('भाग', '।')).toBe(false);
  });

  it('says "done" before गया, "was killed"', () => {
    expect(isParticipleHere('hi', 'दो लोग ', ' गए।')).toBe(true);
    expect(isParticipleHere('hi', 'उसने ', ' है।')).toBe(false);
  });
});
