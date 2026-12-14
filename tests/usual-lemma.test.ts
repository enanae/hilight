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

  it('takes the table\'s usual form when the page names only a rarer one the table also knows (held-out check, 14 Dec)', () => {
    // piccole's definition answer named only the noun piccola, "a small glass of beer"; the table has piccolo first.
    const piccole: DictionaryEntry = { word: 'piccole', phonetic: '', definitions: [{ partOfSpeech: 'Noun', text: 'plural of piccola', formOf: true, lemma: 'piccola' }], lemma: 'piccola' };
    setFormTable('it', parseFormTable('#hilight-forms 1 lemma-edits\npiccola 6e|1\npiccolo 6e|0 6a\n'));
    expect(withUsualLemma('it', piccole).lemma).toBe('piccolo');
    // A table that knows the word only as another word's form says nothing about the page's: the page stays.
    setFormTable('it', parseFormTable('#hilight-forms 1 lemma-edits\npiccolo 6e 6a\n'));
    expect(withUsualLemma('it', piccole).lemma).toBe('piccola');
    setFormTable('it', null);
  });
});

