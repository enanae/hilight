// @vitest-environment node
import { beforeAll, describe, expect, it } from 'vitest';
import { classInSentence } from '../src/app/class-in-sentence';
import { fallbackForms } from '../src/dictionary/fallback-forms';
import { loadWordClasses, wordClassInSentence } from '../src/text/english-word-class';

/** The class of the word between « and ». */
function classOf(sentence: string, language = 'en'): string | undefined {
  const [before = '', word = '', after = ''] = sentence.split(/[«»]/u);
  return wordClassInSentence(before, language, word, after);
}

describe('the class of an English word in its sentence', () => {
  beforeAll(() => loadWordClasses('en'));

  it.each([
    ['She «spoke» to the crowd.', 'verb'],
    ['He finished the «novel» in a week.', 'noun'],
    ['They «swept» the floor.', 'verb'],
    ['Police are «catching» more thieves this year.', 'verb'],
    ['The «state» will pay for the road.', 'noun'],
    ['He «states» that the river is clean.', 'verb'],
    ['This «dress» is long.', 'noun'],
    ['He called when my brother was busy «playing» football.', 'verb'],
    ['It is a «hard» question.', 'adjective'],
    ['We worked «hard» all day.', 'adverb'],
  ])('%s: %s', (sentence, wordClass) => expect(classOf(sentence)).toBe(wordClass));

  it('is a name for a word that is no English word, and the word’s own class for a name made of one', () => {
    expect(classOf('We met «Asante» at the airport.')).toBe('proper noun');
    expect(classOf('They live near the «Bank» of England.')).toBe('noun');
  });

  it('reads a possessive as the word before its ’s', () => {
    expect(classOf('Now, following the «bank’s» closure, they left.')).toBe('noun');
  });

  it('is not guessed for a grammar word, a word with a hyphen, or another language', () => {
    expect(classOf('«The» river is clean.')).toBeUndefined();
    expect(classOf('a «well»-known singer')).toBeUndefined();
    expect(classOf('She «spoke» to the crowd.', 'da')).toBeUndefined();
  });

  it('reads "cannot" as its two words', () => {
    expect(classOf('This «cannot» be done.')).toBeUndefined();
  });

  it('is the one the word panel picks its definition by, for a word that is also a preposition too', () => {
    expect(classInSentence('the wife of a ', 'en', 'close', ' friend')).toBe('adjective');
    expect(classInSentence('She ', 'en', 'spoke', ' to the crowd.')).toBe('verb');
  });
});

describe('an English possessive', () => {
  it('is looked up without its ’s', () => {
    expect(fallbackForms('en', 'bank’s')).toEqual(['bank']);
    expect(fallbackForms('en', "India's")).toEqual(['India']);
    expect(fallbackForms('en', 'boss')).toEqual([]);
  });
});
