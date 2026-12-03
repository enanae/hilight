import { describe, expect, it } from 'vitest';
import { partOfSpeech, shortGloss } from '../src/app/components/vocab/meaning';
import type { DictionaryEntry } from '../src/types';

function entry(definitions: DictionaryEntry['definitions']): DictionaryEntry {
  return { word: 'de', phonetic: '', definitions } as DictionaryEntry;
}

describe('a row\'s short meaning', () => {
  it('passes over the name of a letter to the meaning a reader met', () => {
    const de = entry([
      { partOfSpeech: 'Letter', text: 'The name of the Latin-script letter D.' },
      { partOfSpeech: 'Preposition', text: 'of, from' },
    ]);
    expect(shortGloss(de)).toBe('of, from');
    expect(partOfSpeech(de)).toBe('preposition');
  });

  it('passes over the name of a letter filed as a noun, as Wiktionary files Spanish "de"', () => {
    const de = entry([
      { partOfSpeech: 'Noun', text: 'The name of the Latin-script letter D/d.' },
      { partOfSpeech: 'Preposition', text: 'of, from' },
    ]);
    expect(shortGloss(de)).toBe('of, from');
    const a = entry([
      { partOfSpeech: 'Noun', text: 'Name of the letter A.' },
      { partOfSpeech: 'Preposition', text: 'to, at' },
    ]);
    expect(shortGloss(a)).toBe('to, at');
  });

  it('keeps the letter where it is all the entry has', () => {
    expect(shortGloss(entry([{ partOfSpeech: 'Letter', text: 'The name of the Latin-script letter D.' }]))).toBe('The name of the Latin-script…');
  });
});
