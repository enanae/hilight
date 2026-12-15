// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { parseUsualForms, withUsualFirst } from '../src/forms/usual';
import type { FormTable } from '../src/forms/table';

const table: FormTable = {
  size: { pairs: 3, lemmas: 3 },
  candidates: (key) => ({ van: ['van', 'ir'], como: ['como', 'comer'], iba: ['ir'], eso: ['esto', 'ése'] })[key] ?? null,
  family: () => 0,
  formsOf: () => [],
};

describe('the word a spelling usually is', () => {
  it('reads one "spelling word" pair a line', () => {
    expect([...parseUsualForms('van ir\nera ser\n\n')]).toEqual([
      ['van', 'ir'],
      ['era', 'ser'],
    ]);
  });

  it('comes first among the spelling\'s dictionary forms; other spellings are as the table gives them', () => {
    const usual = withUsualFirst(table, new Map([['van', 'ir'], ['como', 'cosa'], ['iba', 'ir']]));
    expect(usual.candidates('van')).toEqual(['ir', 'van']);
    // A word the table does not give the spelling is not added.
    expect(usual.candidates('como')).toEqual(['como', 'comer']);
    expect(usual.candidates('iba')).toEqual(['ir']);
    expect(usual.candidates('casa')).toBeNull();
  });

  it('puts the spelling itself first where it is usually a word of its own, though the table lists it only in other words\' rows', () => {
    const usual = withUsualFirst(table, new Map([['eso', 'eso']]));
    expect(usual.candidates('eso')).toEqual(['eso', 'esto', 'ése']);
  });

  it('leaves the table as it is when there are none', () => {
    expect(withUsualFirst(table, new Map())).toBe(table);
  });
});
