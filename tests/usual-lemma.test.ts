// @vitest-environment node
import { afterEach, describe, expect, it } from 'vitest';
import { setFormTable } from '../src/forms/registry';
import { parseFormTable } from '../src/forms/table';
import { withUsualFirst } from '../src/forms/usual';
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

  it('takes the word counted in real text though it shares fewer letters, but not the verb of the participle the page names', () => {
    const formOf = (word: string, lemma: string): DictionaryEntry => ({ word, phonetic: '', definitions: [{ partOfSpeech: 'Verb', text: `form of ${lemma}`, formOf: true, lemma }], lemma });
    const danish = parseFormTable('#hilight-forms 1 lemma-edits\nsyn 3et|0\nsyne 4t|1\n');
    setFormTable('da', danish);
    expect(withUsualLemma('da', formOf('synet', 'syne')).lemma).toBe('syne');
    setFormTable('da', withUsualFirst(danish, new Map([['synet', 'syn']])));
    expect(withUsualLemma('da', formOf('synet', 'syne')).lemma).toBe('syn');
    setFormTable('da', null);
    const spanish = parseFormTable('#hilight-forms 1 lemma-edits\nabierto 6as|1\nabrir 2ierto|0 2iertas|0\n');
    setFormTable('es', withUsualFirst(spanish, new Map([['abiertas', 'abrir'], ['abierto', 'abrir']])));
    expect(withUsualLemma('es', formOf('abiertas', 'abierto')).lemma).toBe('abierto');
  });

  it('never takes a capitalised noun for a word in lower case: German spiele in "wenn ich spiele" is spielen', () => {
    const spiele: DictionaryEntry = { word: 'spiele', phonetic: '', definitions: [{ partOfSpeech: 'Verb', text: 'first-person singular present of spielen', formOf: true, lemma: 'spielen' }], lemma: 'spielen' };
    setFormTable('de', parseFormTable('#hilight-forms 1 lemma-edits\nSpiel 0spiele|0\nspielen 5e|1\n'));
    expect(withUsualLemma('de', spiele).lemma).toBe('spielen');
    setFormTable('de', null);
  });

  it('never takes a form that explains less of the word than the page\'s: Turkish kazanı is kazan, not kaza', () => {
    const kazani: DictionaryEntry = { word: 'kazanı', phonetic: '', definitions: [{ partOfSpeech: 'Noun', text: 'definite accusative singular of kazan', formOf: true, lemma: 'kazan' }], lemma: 'kazan' };
    setFormTable('tr', parseFormTable('#hilight-forms 1 lemma-edits\nkaza 4nı|0\nkazan 5ı|1\n'));
    expect(withUsualLemma('tr', kazani).lemma).toBe('kazan');
    setFormTable('tr', null);
  });

  it('keeps the page\'s dictionary form in Arabic, where the table\'s order of words spelled alike means nothing', () => {
    const sharikat: DictionaryEntry = { word: 'الشركات', phonetic: '', definitions: [{ partOfSpeech: 'Noun', text: 'definite plural of شَرِكَة', formOf: true, lemma: 'شركة' }], lemma: 'شركة' };
    setFormTable('ar', parseFormTable('#hilight-forms 1 lemma-edits\nشرك 0الشركات|0\nشركة 0الشركات|1\n'));
    expect(withUsualLemma('ar', sharikat).lemma).toBe('شركة');
    setFormTable('ar', null);
  });
});
