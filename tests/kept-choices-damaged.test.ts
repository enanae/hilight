// What the small records beside the saved words do when what is stored is damaged, full or gone: they start again from
// nothing and keep working, and no reader is stopped by them.
import { beforeEach, describe, expect, it } from 'vitest';
import type { Level } from '../src/types';
import { FORMS_LEFT_KEY, formsLeft, leaveForms } from '../src/vocab/forms-left';
import { dropChanged, noteQuickMark, QUICK_MARKS_KEY, quickMarksVersion, waitingMarks } from '../src/vocab/quick-marks';
import { createList, renameList, WORD_LISTS_KEY, wordLists } from '../src/vocab/word-lists';

const setLevels = (levels: Record<string, Level>) => (word: string): Level => levels[word] ?? 0;

beforeEach(() => {
  localStorage.clear();
});

describe('words marked with one tap', () => {
  const casa = { word: 'casa', level: 1 as Level, book: 'b', section: 0, sentence: '', at: 10 };
  const gato = { ...casa, word: 'gato', at: 20 };

  it('start again from nothing when what is stored cannot be read', () => {
    localStorage.setItem(QUICK_MARKS_KEY, '{"es": [');
    expect(waitingMarks('es', setLevels({ casa: 1 }))).toEqual([]);
    noteQuickMark('es', casa);
    expect(waitingMarks('es', setLevels({ casa: 1 }))).toMatchObject([{ word: 'casa' }]);
  });

  it('are let go once the word has another level, and the rest stay', () => {
    noteQuickMark('es', casa);
    noteQuickMark('es', gato);
    dropChanged('es', setLevels({ casa: 2, gato: 1 }));
    // Asked with every word back at its first level: only the notes that are left can answer.
    expect(waitingMarks('es', () => 1).map((mark) => mark.word)).toEqual(['gato']);
    dropChanged('es', setLevels({}));
    expect(waitingMarks('es', () => 1)).toEqual([]);
  });

  it('tell nobody when no word changed', () => {
    noteQuickMark('es', casa);
    const before = quickMarksVersion.value;
    dropChanged('es', setLevels({ casa: 1 }));
    dropChanged('da', setLevels({}));
    expect(quickMarksVersion.value).toBe(before);
  });
});

describe("the reader's own word lists", () => {
  it('start again from nothing when what is stored cannot be read', () => {
    localStorage.setItem(WORD_LISTS_KEY, 'not json');
    expect(wordLists('es')).toEqual([]);
    expect(createList('es', 'Travel')).toMatchObject({ name: 'Travel', items: [] });
    expect(wordLists('es')).toHaveLength(1);
  });

  it('made at the same moment are still two lists', () => {
    const at = 1_000;
    const ids = ['Food', 'Travel', 'Home'].map((name) => createList('es', name, [], at)!.id);
    expect(new Set(ids).size).toBe(3);
  });

  it('keep their name when the new one is only spaces', () => {
    const { id } = createList('es', 'Food')!;
    renameList('es', id, '   ');
    expect(wordLists('es')[0]!.name).toBe('Food');
    renameList('es', id, ' Meals ');
    expect(wordLists('es')[0]!.name).toBe('Meals');
  });
});

describe('forms left at their own levels', () => {
  it('start again from nothing when what is stored cannot be read', () => {
    localStorage.setItem(`${FORMS_LEFT_KEY}:es`, '{');
    localStorage.setItem(FORMS_LEFT_KEY, '{');
    expect([...formsLeft('es')]).toEqual([]);
    leaveForms('es', ['ser']);
    expect([...formsLeft('es')]).toEqual(['ser']);
  });
});
