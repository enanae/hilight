/**
 * Sprint 2, story 2.9: the small number mismatches left from step B2 (one source per number). Each figure says what it
 * counts: phrases are not called words, a long next chapter says which pages were counted, and the days a change can be
 * undone come from the store that keeps them.
 */
import { describe, expect, it } from 'vitest';
import 'fake-indexeddb/auto';

const { warmUpCount } = await import('../src/app/chapter-end');
const { phraseItem } = await import('../src/practice/items');
const { scopeOf } = await import('../src/app/warm-up');
const { startLabel } = await import('../src/app/format');
const { fewerThan } = await import('../src/app/components/practice/StartChoice');
const { KEEP_CHANGES_DAYS, KEEP_CHANGES_MS } = await import('../src/vocab/changes');

describe('phrases are named as phrases', () => {
  it('in the chapter end warm-up count', () => {
    expect(warmUpCount(['casa', 'perro'])).toBe('2 words');
    expect(warmUpCount(['casa', phraseItem('p1')])).toBe('1 word and 1 phrase');
    expect(warmUpCount([phraseItem('p1'), phraseItem('p2')])).toBe('2 phrases');
  });

  it('on the Start button and in the greyed-out sizes line, when the words due bring phrases', () => {
    expect(startLabel('Start', 12, 'words and phrases')).toBe('Start with 12 words and phrases');
    expect(startLabel('Start', 1, 'words and phrases')).toBe('Start with 1 word or phrase');
    expect(fewerThan(4, 'words and phrases')).toBe('There are only 4 words and phrases to practise.');
  });
});

describe('a long next chapter says which pages were counted', () => {
  const ahead = { book: {} as never, language: 'es', sectionIndex: 3, label: 'Capítulo III', kind: 'next' as const, pages: null, scan: { words: new Map(), phrases: new Map() } };

  it('the whole chapter when it was counted whole', () => {
    expect(scopeOf(ahead)).toBe('in Capítulo III');
  });

  it('its first pages when only those were', () => {
    expect(scopeOf({ ...ahead, firstPages: 4 })).toBe('on the first 4 pages of Capítulo III');
  });
});

describe('the days a change can be undone', () => {
  it('come from how long the changes are kept', () => {
    expect(KEEP_CHANGES_DAYS * 24 * 60 * 60 * 1000).toBe(KEEP_CHANGES_MS);
  });
});
