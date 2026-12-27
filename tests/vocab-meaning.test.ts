// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { fittingGloss, shortGloss } from '../src/app/components/vocab/meaning';
import { definitionOf } from '../src/app/shown-definition';
import type { DictionaryEntry } from '../src/types';

function entry(definitions: DictionaryEntry['definitions']): DictionaryEntry {
  return { word: 'de', phonetic: '', definitions } as DictionaryEntry;
}

/** The row's short definition of a word the reader has done nothing with. */
const rowGloss = (of: DictionaryEntry) => shortGloss(of, { language: 'es', word: of.word }, null);

describe('a row\'s short meaning', () => {
  it('is the word\'s own, not that of a word with other capitals: goat, not GOAT', () => {
    const goat = { word: 'goat', phonetic: '', lemma: 'GOAT', definitions: [{ text: 'a mammal with horns', partOfSpeech: 'Noun' }], lemmaDefinitions: [{ text: 'a member of the government of all the talents', partOfSpeech: 'Noun' }] };
    expect(rowGloss(goat)).toBe('a mammal with horns');
  });

  it('is the definition the word page shows first: HiLight\'s own before the dictionary\'s', () => {
    const wollen = entry([
      { partOfSpeech: 'Adjective', text: 'wool; woolen, woollen' },
      { partOfSpeech: 'Verb', text: 'to want; to wish' },
      { partOfSpeech: 'Auxiliary', text: 'want (to)', ownSense: true },
    ] as DictionaryEntry['definitions']);
    expect(rowGloss(wollen)).toBe('want (to)');
  });

  it('says every sense where they fit, else the first', () => {
    const says = (text: string) => rowGloss(entry([{ partOfSpeech: 'Noun', text }]));
    expect(says('letter; handwriting; lyrics')).toBe('letter; handwriting; lyrics');
    expect(says('river; the Yellow River, the second-longest in China')).toBe('river');
    expect(says('short (of little height; not tall)')).toBe('short');
    expect(says('to be: to exist; to live')).toBe('to be');
  });

  it('gives a part of a word one sense only', () => {
    expect(fittingGloss(entry([{ partOfSpeech: 'Noun', text: 'letter; handwriting; lyrics' }]), null)).toBe('letter');
  });

  it('passes over the name of a letter to the meaning a reader met', () => {
    const de = entry([
      { partOfSpeech: 'Letter', text: 'The name of the Latin-script letter D.' },
      { partOfSpeech: 'Preposition', text: 'of, from' },
    ]);
    expect(rowGloss(de)).toBe('of, from');
    expect(definitionOf(de, { language: 'es', word: 'de' }, null)?.group.kind).toBe('preposition');
  });

  it('passes over the name of a letter filed as a noun, as Wiktionary files Spanish "de"', () => {
    const de = entry([
      { partOfSpeech: 'Noun', text: 'The name of the Latin-script letter D/d.' },
      { partOfSpeech: 'Preposition', text: 'of, from' },
    ]);
    expect(rowGloss(de)).toBe('of, from');
    const a = entry([
      { partOfSpeech: 'Noun', text: 'Name of the letter A.' },
      { partOfSpeech: 'Preposition', text: 'to, at' },
    ]);
    expect(rowGloss(a)).toBe('to, at');
  });

  it('keeps a bracket that is part of the meaning (here, a person), and drops explanations', () => {
    // Korean 날아오다 showed "to fly", which is 날다 (Ane, 15 Dec 2026).
    expect(rowGloss(entry([{ partOfSpeech: 'Verb', text: 'to fly (here) (towards a destination)' }]))).toBe('to fly (here)');
    expect(rowGloss(entry([{ partOfSpeech: 'Adjective', text: 'short (of little height)' }]))).toBe('short');
    expect(rowGloss(entry([{ partOfSpeech: 'Noun', text: 'rooster (male chicken)' }]))).toBe('rooster');
    expect(rowGloss(entry([{ partOfSpeech: 'Verb', text: 'to fetch (a person)' }]))).toBe('to fetch (a person)');
    expect(rowGloss(entry([{ partOfSpeech: 'Noun', text: '(colloquial) mate' }]))).toBe('mate');
  });

  it('leaves out other spellings before the definition', () => {
    // のむ showed "飲む, 呑む" in place of a definition (simulated readers, 27 Dec 2026).
    expect(rowGloss(entry([{ partOfSpeech: 'Verb', text: '飲む, 呑む: to drink; to swallow' }]))).toBe('to drink; to swallow');
  });

  it('keeps the letter where it is all the entry has', () => {
    expect(rowGloss(entry([{ partOfSpeech: 'Letter', text: 'The name of the Latin-script letter D.' }]))).toBe('The name of the Latin-script…');
  });
});

describe('a part\'s meaning in the word it helps build', () => {
  const bajo = entry([
    { partOfSpeech: 'Adjective', text: 'short (of little height)' },
    { partOfSpeech: 'Adjective', text: 'low, ground (situated close to the ground)' },
    { partOfSpeech: 'Adverb', text: 'low' },
    { partOfSpeech: 'Preposition', text: 'under (in both literal and figurative senses)' },
    { partOfSpeech: 'Verb', text: 'first-person singular present indicative of bajar', formOf: true },
  ]);
  const debajo = entry([
    { partOfSpeech: 'Adverb', text: 'underneath' },
    { partOfSpeech: 'Adverb', text: 'below' },
  ]);

  it('takes the definition that fits the whole word: debajo is de + bajo "under", not bajo "short"', () => {
    expect(fittingGloss(bajo, debajo)).toBe('under');
  });

  it('keeps the part\'s main definition when none of its definitions shares a word with the whole', () => {
    const de = entry([{ partOfSpeech: 'Preposition', text: 'of, from' }]);
    expect(fittingGloss(de, debajo)).toBe('of, from');
    expect(fittingGloss(bajo, entry([{ partOfSpeech: 'Noun', text: 'a basement' }]))).toBe('short');
  });

  it('keeps the main definition while the whole word is not found yet', () => {
    expect(fittingGloss(bajo, null)).toBe('short');
  });

  it('matches a word inside a longer one: glauben "to believe" in unglaublich "unbelievable"', () => {
    const glauben = entry([
      { partOfSpeech: 'Verb', text: 'to think, to suppose' },
      { partOfSpeech: 'Verb', text: 'to believe' },
    ]);
    expect(fittingGloss(glauben, entry([{ partOfSpeech: 'Adjective', text: 'unbelievable, incredible' }]))).toBe('to believe');
  });
});
