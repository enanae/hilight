import { describe, expect, it } from 'vitest';
import { englishBase, ownWords, senseFittingTranslation } from '../src/app/sense-fit';
import { wordClass } from '../src/app/components/word-panel/senses';
import type { DictionaryEntry } from '../src/types';

describe('the meaning the translation fits (F1)', () => {
  const era = ['era, age', 'to be (essentially or identified as)', 'to be (in the passive voice)'];

  it('picks "to be" for era when the translation says "was", not the noun era', () => {
    expect(senseFittingTranslation(era, 'Mrs Potter was the sister of Mrs Dursley, but they had not seen each other…', 'en')).toBe(1);
  });

  it('picks by the words outside brackets, the most shared winning', () => {
    const suave = ['gentle, mild', 'soft, smooth (to the touch)', 'quiet, low (of a sound)'];
    expect(senseFittingTranslation(suave, 'Suddenly he felt something soft brushing his forehead.', 'en')).toBe(1);
  });

  it('reads "it\'s" as "it is": French est is être\'s "to be", not "east"', () => {
    const est = ['east', 'east', 'to be', 'to exist'];
    expect(senseFittingTranslation(est, 'It’s the season of the harvest.', 'en')).toBe(2);
    expect(senseFittingTranslation(est, 'The wind came from the east.', 'en')).toBe(0);
  });

  it('matches a meaning made only of small words by them: "Ein Elefant" is "An elephant", the article, not the numeral', () => {
    expect(senseFittingTranslation(['one', 'the same', 'a, an'], 'An elephant wants to drink water.', 'en')).toBe(2);
  });

  it('finds no fit when the translation shares no word', () => {
    expect(senseFittingTranslation(['house, home', 'household, family'], 'Marta lived by the river.', 'en')).toBe(-1);
  });

  it('takes the usual English endings off', () => {
    expect(['brushing', 'stopped', 'lived', 'flies', 'boxes', 'was', 'children'].map(englishBase)).toEqual(['brush', 'stop', 'liv', 'fly', 'box', 'be', 'child']);
  });

  it('compares other languages word for word', () => {
    expect(senseFittingTranslation(['Haus', 'Familie'], 'Die Familie wohnte am Fluss.', 'de')).toBe(1);
  });
});

describe("the header's class follows the meaning shown", () => {
  const entry = {
    word: 'era',
    lemma: 'ser',
    definitions: [
      { text: 'era, age', partOfSpeech: 'noun' },
      { text: 'first/third-person singular imperfect indicative of ser', partOfSpeech: 'verb', formOf: true, lemma: 'ser' },
    ],
    lemmaDefinitions: [{ text: 'to be (essentially or identified as)', partOfSpeech: 'verb' }],
  } as unknown as DictionaryEntry;

  it('says "verb · ser" for a meaning of ser, and only "noun" for the noun era', () => {
    expect(wordClass(entry, 'era', { text: 'to be (essentially or identified as)', partOfSpeech: 'Verb' })).toBe('verb · ser');
    expect(wordClass(entry, 'era', { text: 'era, age', partOfSpeech: 'Noun' })).toBe('noun');
  });
});

describe('English irregular forms (check of 10 Dec 2026)', () => {
  it('reads "spent", "wore" and "drew" as their verbs, so "Il passa trois jours" is "to spend (time)"', () => {
    expect(['spent', 'wore', 'drew', 'held', 'caught', 'stood'].map(englishBase)).toEqual(['spend', 'wear', 'draw', 'hold', 'catch', 'stand']);
    expect(senseFittingTranslation(['to pass; to go past', 'to cross (a border)', 'to spend (time)'], 'spent', 'en')).toBe(2);
  });

  it('keeps words that are far more often nouns themselves', () => {
    expect(englishBase('ground')).toBe('ground');
    expect(englishBase('was')).toBe('be');
  });
});

describe("a definition's possessive 's (quedarse, 10 Dec 2026)", () => {
  it('is not "is": "Tinggi was silent" does not fit "to kid, to pull someone\'s leg"', () => {
    expect(senseFittingTranslation(["to kid, to pull someone's leg", 'to be (as a result of something), to end up'], 'Tinggi was', 'en')).toBe(1);
  });
});

describe('a translation that fits none of a word\'s rare meanings (través outside "a través de"; 10 Dec 2026)', () => {
  it('stands in when every meaning is marked as hardly used and the word\'s own words fit none', async () => {
    const { onlyRareSenses, translationFitsNoSense } = await import('../src/app/sense-fit');
    const traves = [{ partOfSpeech: 'Noun', text: 'bend, turn', labels: ['uncommon'] }];
    expect(onlyRareSenses(traves)).toBe(true);
    expect(onlyRareSenses([...traves, { partOfSpeech: 'Noun', text: 'crossbeam' }])).toBe(false);
    const through = { whole: 'Harry murmured through the glass.', own: ['through'], to: 'en' };
    expect(translationFitsNoSense(traves, through)).toBe(true);
    expect(translationFitsNoSense(traves, { ...through, own: ['turn'] })).toBe(false);
    expect(translationFitsNoSense(traves, { ...through, own: ['the'] })).toBe(false);
    expect(translationFitsNoSense(traves, null)).toBe(false);
  });
});

describe('ownWords', () => {
  const said = (...own: string[]) => ownWords({ own, to: 'en' } as unknown as Parameters<typeof ownWords>[0]);

  it("leaves off the words at either end that say nothing, and stands in for nothing when none says something", () => {
    expect(said('nose', 'and')).toBe('nose');
    expect(said('with')).toBeNull();
    expect(said('looked', 'at')).toBe('looked');
    expect(said('put', 'on', 'top')).toBe('put on top');
  });
});
