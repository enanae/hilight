import { describe, expect, it } from 'vitest';
import { fewerThan, phrasesText } from '../src/app/components/practice/StartChoice';

describe('the line over My phrases (R23 nina-12)', () => {
  it('names the language, and says why fewer can be practised than are saved', () => {
    expect(phrasesText(16, 16, 'French')).toBe('You have 16 saved French phrases.');
    expect(phrasesText(1, 1, 'French')).toBe('You have 1 saved French phrase.');
    expect(phrasesText(16, 7, 'French', 1)).toBe('7 of your 16 saved French phrases can be practised now. 8 are at levels that are not practised, and you knew 1 today.');
    expect(phrasesText(16, 15, 'French')).toBe('15 of your 16 saved French phrases can be practised now. 1 is at a level that is not practised.');
    expect(phrasesText(5, 3, 'French', 2)).toBe('3 of your 5 saved French phrases can be practised now. You knew 2 today.');
  });
});

describe('fewerThan (R23 margit-9)', () => {
  it('says why the larger numbers are greyed out', () => {
    expect(fewerThan(1, 'words')).toBe('There is only 1 word to practise.');
    expect(fewerThan(4, 'words')).toBe('There are only 4 words to practise.');
    expect(fewerThan(4, 'words', 'today')).toBe('There are only 4 words to practise today.');
    expect(fewerThan(2, 'words', 'new')).toBe('There are only 2 words that you have not practised yet.');
    expect(fewerThan(1, 'words and phrases', 'new')).toBe('There is only 1 word or phrase that you have not practised yet.');
    expect(fewerThan(1, 'phrases')).toBe('There is only 1 phrase to practise.');
  });
});
