import { afterEach, describe, expect, it } from 'vitest';
import { setFormTable } from '../src/forms/registry';
import { parseFormTable } from '../src/forms/table';
import { withUsualLemma } from '../src/dictionary/usual-lemma';
import type { DictionaryEntry } from '../src/types';

// rocas' page names the adjective roco before the noun roca: Wiktionary puts adjectives before nouns (Ane, 10 Dec 2026).
const rocas: DictionaryEntry = {
  word: 'rocas',
  phonetic: '',
  definitions: [
    { partOfSpeech: 'Adjective', text: 'feminine plural of roco', formOf: true, lemma: 'roco' },
    { partOfSpeech: 'Noun', text: 'plural of roca', formOf: true, lemma: 'roca' },
  ],
  lemma: 'roco',
};

afterEach(() => setFormTable('es', null));

describe('withUsualLemma', () => {
  it("takes the dictionary form the table of forms knows, not the page's first", () => {
    setFormTable('es', parseFormTable('#hilight-forms 1 lemma-edits\nroca 4|0 4s|0\n'));
    expect(withUsualLemma('es', rocas).lemma).toBe('roca');
  });

  it('keeps the entry as it is when the table names none of its forms, or there is no table', () => {
    expect(withUsualLemma('es', rocas)).toBe(rocas);
    setFormTable('es', parseFormTable('#hilight-forms 1 lemma-edits\nroce 4|0 4s|0\n'));
    expect(withUsualLemma('es', rocas)).toBe(rocas);
  });
});
