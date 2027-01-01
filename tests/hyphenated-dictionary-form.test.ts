import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { fallbackForms } from '../src/dictionary/fallback-forms';
import { setFormTable } from '../src/forms/registry';
import { parseFormTable } from '../src/forms/table';

describe('the dictionary form of a word joined by a hyphen', () => {
  beforeAll(() => setFormTable('ru', parseFormTable('#hilight-forms 1 lemma-edits\nвосточный 9|0 7ой|0\n')));
  afterAll(() => setFormTable('ru', null));

  it('is that of its last word (юго-восточной: юго-восточный "south-eastern", not "eastern")', () => {
    expect(fallbackForms('ru', 'юго-восточной')[0]).toBe('юго-восточный');
  });

  it('is not guessed for a word that ends in a hyphen', () => {
    expect(fallbackForms('ru', 'юго-')).not.toContain('юго-');
  });
});
