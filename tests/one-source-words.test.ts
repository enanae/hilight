// @vitest-environment node
// B2, one source for every number: each count of the reader's words that a change, a restore or a level's removal says
// comes from one function in src/vocab/word-count.ts (rule 8 in docs/numbers.md).
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Level } from '../src/types';

// The word a level belongs to: abrió and abrimos are forms of abrir.
const DICTIONARY: Record<string, string> = { abrió: 'abrir', abrimos: 'abrir' };
vi.mock('../src/vocab/vocabulary', () => ({
  levelOrder: (level: number) => level,
  vocabulary: { levelWord: (_language: string, word: string) => DICTIONARY[word] ?? word, saved: () => [] },
}));

const { setCorrections } = await import('../src/text/corrections');
const { changedWords, namesOf, rowsAfter, rowsWordCount, rowsWordCounts } = await import('../src/vocab/word-count');
const { changedRows } = await import('../src/app/changed-rows');

afterEach(() => setCorrections('es', null));

const KNOWN = 2 as Level;

describe('changedWords', () => {
  it('counts the words a change gave a level; the message after Mark the rest Known or K, its list (changedRows), Recent changes and its Undo, and Forget read it', () => {
    setCorrections('es', { joins: [], splits: [], forms: [], names: ['Rosa'] });
    // What vocabulary.set returned for "Mark 3 words Known": abrir's own row, two of its forms cleared under it, a name.
    const previous = [
      { word: 'abrió', level: 1 as Level },
      { word: 'abrir', level: 0 as Level },
      { word: 'abrimos', level: 1 as Level },
      { word: 'casa', level: 0 as Level },
      { word: 'mesa', level: 0 as Level },
      { word: 'Rosa', level: 0 as Level },
    ];
    // Six stored rows are three words: abrir once (its own row named), casa and mesa; the name is not counted.
    expect(changedWords('es', previous).map((row) => row.word)).toEqual(['abrir', 'casa', 'mesa']);
    expect(changedRows('es', previous, KNOWN)).toEqual([
      { word: 'abrir', from: 0, to: KNOWN },
      { word: 'casa', from: 0, to: KNOWN },
      { word: 'mesa', from: 0, to: KNOWN },
    ]);
  });

  it('names a word whose forms alone changed once, by its first form', () => {
    expect(changedWords('es', [{ word: 'abrió' }, { word: 'abrimos' }])).toEqual([{ word: 'abrió' }]);
  });
});

describe('rowsWordCounts', () => {
  it('counts a language rows as savedWordCount does; the restore preview (Words in it, Known before and after) and removing a level read it', () => {
    setCorrections('es', { joins: [], splits: [], forms: [], names: ['Rosa'] });
    expect(namesOf('es')).toEqual(new Set(['Rosa']));
    const saved = [
      { word: 'abrió', level: KNOWN },
      { word: 'abrimos', level: KNOWN },
      { word: 'casa', level: 1 as Level },
      { word: 'Rosa', level: KNOWN },
    ];
    // Stored rows at Known are three (two forms and a name); Known words are one.
    expect(rowsWordCounts('es', saved).byLevel.get(KNOWN)).toBe(1);
    expect(rowsWordCount('es', saved)).toBe(2);
    // A backup's row for casa at Known, written over this device's rows: two Known words after.
    const after = rowsAfter(saved, [{ word: 'casa', level: KNOWN }]);
    expect(rowsWordCounts('es', after).byLevel.get(KNOWN)).toBe(2);
    // Level 0 removes a row (Replace removing a word added since).
    expect(rowsWordCount('es', rowsAfter(saved, [{ word: 'casa', level: 0 as Level }]))).toBe(1);
  });
});
