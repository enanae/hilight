// @vitest-environment node
// B2, one source for every number: a reading session's marks, the words due for practice and a sort's round are each
// counted by one function, and every screen that says the number reads it.
import { describe, expect, it } from 'vitest';
import { BULK_NOTE_WORDS, bulkMarksOf, bulkWordsByDay, sittingMarks, withBulk, withLevel, withoutBulk, withoutBulkLevels, withoutMarks, type Sitting } from '../src/diary/sittings';
import { dayOf } from '../src/days';
import { dueParts, isDueAgain, type PracticeRecord } from '../src/practice/schedule';
import { BEFORE_ROUND, roundTake } from '../src/pile/pile';

const AT = Date.UTC(2026, 11, 10, 19);

function sitting(): Sitting {
  return { id: 's1', language: 'es', book: 'b', title: 'Book', start: AT, end: AT, startSection: 0, endSection: 0, words: [] };
}

const many = (n: number) => Array.from({ length: n }, (_, i) => `w${i}`);

describe('sittingMarks', () => {
  it("counts a session's marks; History's entry, its Undo question and the chapter end's \"N words marked this evening\" read it", () => {
    // Two words marked one by one, then Mark the rest known on 793: noteLevels puts their changes on the words, and
    // noteBulkMark takes them off again into the bulk notes.
    let s = withLevel(withLevel(sitting(), 'leer', 0, 1), 'comer', 0, 3);
    for (const word of many(793)) s = withLevel(s, word, 0, 2);
    s = withBulk(withoutBulkLevels(s, many(793), 0, 2), { at: AT, level: 2, words: many(793) });
    // The 300-word cap no longer holds the mark's words: the sitting's own words are the two marked by hand.
    expect(s.words.map((w) => w.word)).toEqual(['leer', 'comer']);
    const marks = sittingMarks(s);
    expect(marks.oneByOne).toEqual(['leer', 'comer']);
    expect(marks.allAtOnce).toHaveLength(793);
  });

  it('keeps a look-up of a word a bulk mark changed', () => {
    let s: Sitting = { ...sitting(), words: [{ word: 'casa', looked: true }] };
    s = withLevel(s, 'casa', 0, 2);
    expect(withoutBulkLevels(s, ['casa'], 0, 2).words).toEqual([{ word: 'casa', looked: true }]);
  });

  it('drops the bulk notes once the marks are undone', () => {
    const s = withBulk(sitting(), { at: AT, level: 2, words: ['a', 'b'] });
    expect(withoutMarks(s, new Set()).bulk).toBeUndefined();
  });
});

describe('withBulk', () => {
  it('keeps every word of a bulk mark, in notes of BULK_NOTE_WORDS; Sort ("Marked Known all at once"), Vocabulary\'s days and the chapter end read them', () => {
    const s = withBulk(sitting(), { at: AT, level: 2, words: many(793) });
    expect(s.bulk!.map((note) => note.words.length)).toEqual([BULK_NOTE_WORDS, 793 - BULK_NOTE_WORDS]);
    // Sort's source takes every note's words: all 793, the number "You can look these 793 over in Sort" says.
    expect(bulkMarksOf([s], 'es').flatMap(({ mark }) => mark.words)).toHaveLength(793);
    // Vocabulary's Recent says "≡ 793" for the day, not "≡ 400".
    expect(bulkWordsByDay([s], 'es').get(dayOf(AT))!.size).toBe(793);
    // Its Undo takes every note of the mark back, and only that mark's.
    const two = withBulk(s, { at: AT + 1, level: 2, words: ['x'] });
    expect(withoutBulk(two, many(793)).bulk).toEqual([{ at: AT + 1, level: 2, words: ['x'] }]);
  });
});

describe('dueParts', () => {
  const NOW = AT;
  const records: Record<string, PracticeRecord> = {
    later: { box: 2, due: NOW + 1 },
    due: { box: 2, due: NOW - 10 },
    missed: { box: 0, due: NOW, missed: true },
  };
  it("splits items by rule 9; Practice's \"101 words are due. 450 more you have not practised yet.\", All due and \"Practise 5 more\" read it", () => {
    expect(isDueAgain(undefined, NOW)).toBe(false);
    const { due, fresh } = dueParts(['new', 'later', 'due', 'missed'], (item) => records[item], NOW);
    // The missed first, then the longest due; never a word not practised yet, which comes after them.
    expect(due).toEqual(['missed', 'due']);
    expect(fresh).toEqual(['new']);
  });
});

describe('roundTake', () => {
  it("is how many words a round of Sort takes; Sort's start, the setup page's \"Sort 14 common words\" and the sort read it", () => {
    expect(roundTake({ id: 'before', words: many(50) }, 6)).toBe(BEFORE_ROUND);
    expect(roundTake({ id: 'before', words: many(14) }, 6)).toBe(14);
    expect(roundTake({ id: 'came-back', words: many(50) }, 12)).toBe(12);
  });
});
