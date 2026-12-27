// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { isLetterName, lettersLast } from '../src/dictionary/letter-names';
import { fittingSense } from '../src/dictionary/sense-fit';
import { entryFittingSentence } from './helpers/entry-fitting-sentence';
import { lemmaDefinitionsOfItsKind } from '../src/dictionary/wiktionary';
import type { DictionaryEntry } from '../src/types';

const letterS = { partOfSpeech: 'Noun', text: 'The name of the Latin script letter S/s.' };
const that = { partOfSpeech: 'Determiner', text: 'that' };

describe("a letter's name (esos, 10 Dec 2026)", () => {
  it('is known in the ways Wiktionary words it', () => {
    expect(isLetterName('The name of the Latin script letter S/s.')).toBe(true);
    expect(isLetterName('The name of the Latin-script letter D/d.')).toBe(true);
    expect(isLetterName('name of the letter B')).toBe(true);
    expect(isLetterName('those')).toBe(false);
    expect(isLetterName('a letter (written message)')).toBe(false);
  });

  it('goes after every other sense', () => {
    expect(lettersLast([letterS, that]).map((d) => d.text)).toEqual(['that', letterS.text]);
  });

  it('is never picked while another sense is there, though "those" in the translation says nothing', () => {
    const translations = { whole: 'making noise like crazy those hooligans', own: ['those'], to: 'en' };
    expect(fittingSense([letterS, that], translations)).toBe(1);
    expect(fittingSense([letterS, that], null, 'noun')).toBe(-1);
    // Only a letter's name: nothing fits, and a screen shows the dictionary's first, that name.
    expect(fittingSense([letterS], null, 'noun')).toBe(-1);
  });

  it('is not what Practice asks for esos, even from an entry read before 10 Dec', () => {
    const esos: DictionaryEntry = {
      word: 'esos',
      phonetic: '',
      lemma: 'ese',
      definitions: [{ partOfSpeech: 'Determiner', text: 'plural of ese', formOf: true, lemma: 'ese' }],
      lemmaDefinitions: [letterS, that],
    };
    const shown = entryFittingSentence(esos, { whole: 'those hooligans', own: ['those'], to: 'en' });
    expect(shown.lemmaDefinitions?.[0]?.text).toBe('that');
    expect(lemmaDefinitionsOfItsKind({ ...esos, definitions: [] }, [letterS, that]).map((d) => d.text)).toEqual(['that', letterS.text]);
  });
});
