import { describe, expect, it } from 'vitest';
import { layParadigm } from '../src/forms/paradigm-layout';
import type { Paradigm } from '../src/forms/paradigms';

const TENER: Paradigm = {
  word: 'tener',
  kind: 'verb',
  cells: new Map([
    ['ind.pres.1s', 'tengo'],
    ['ind.pres.3s', 'tiene'],
    ['ind.impf.1s', 'tenía'],
    ['ind.impf.3s', 'tenía'],
    ['sub.pres.3p', 'tengan'],
    ['inf', 'tener'],
  ]),
};
const MET: Record<string, number> = { tenía: 20, tengo: 3, tengan: 1 };

describe('layParadigm (story VT15)', () => {
  it('lays a Spanish verb out in Indicative, Subjunctive and Other, one row per person, with the forms met', () => {
    const table = layParadigm('es', TENER, (form) => MET[form] ?? 0)!;
    expect(table.groups.map((g) => g.name)).toEqual(['Indicative', 'Subjunctive', 'Other']);
    const present = table.groups[0]!.cards[0]!;
    expect(present.title).toBe('Present');
    expect(present.cells.map((c) => [c.label, c.form, c.met])).toEqual([
      ['yo', 'tengo', 3],
      ['él, ella, usted', 'tiene', 0],
    ]);
    expect(present.seen).toBe(1);
    // tenía is one form met, though it fills two cells.
    expect(table.groups[0]!.cards[1]!.seen).toBe(1);
    expect(table.seen).toBe(3);
  });

  it('has no table for a language without a layout', () => {
    expect(layParadigm('fr', TENER, () => 0)).toBeNull();
  });
});
