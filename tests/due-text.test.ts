import { describe, expect, it } from 'vitest';
import { dueText, fewerThan, phrasesText } from '../src/app/components/practice/StartChoice';

const DAY = 24 * 60 * 60 * 1000;
const NOW = Date.UTC(2026, 11, 9, 12);

describe('dueText (R22 hana-4: Practice after months away)', () => {
  it('names the language with the words', () => {
    expect(dueText(240, 0, 'Norwegian', NOW - DAY, NOW)).toBe('240 Norwegian words are due.');
    expect(dueText(0, 3, 'French', null, NOW)).toBe('No French words are due. There are 3 French words you have not practised yet.');
  });

  it('says since when the oldest has waited, after two weeks or more', () => {
    expect(dueText(240, 2, 'Norwegian', Date.UTC(2026, 8, 12, 12), NOW)).toBe('240 Norwegian words are due. Some have been due since 12 September. There are also 2 Norwegian words you have not practised yet.');
    expect(dueText(1, 0, 'Norwegian', NOW - 20 * DAY, NOW)).toBe('1 Norwegian word is due. It has been due since 19 November.');
    expect(dueText(5, 0, 'Norwegian', NOW - 13 * DAY, NOW)).toBe('5 Norwegian words are due.');
  });

  it('gives the year for a wait from another year', () => {
    expect(dueText(3, 0, 'Spanish', Date.UTC(2025, 4, 6, 12), NOW)).toBe('3 Spanish words are due. Some have been due since 6 May 2025.');
  });
});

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
    expect(fewerThan(1, 'phrases')).toBe('There is only 1 phrase to practise.');
  });
});
