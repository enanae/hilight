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
  it('lays a Spanish verb out by mood (Indicative, Subjunctive, Imperative; the infinitive in a group with no tab), one row per person, with the forms met', () => {
    const table = layParadigm('es', TENER, (form) => MET[form] ?? 0)!;
    expect(table.groups.map((g) => g.name)).toEqual(['Indicative', 'Subjunctive', '']);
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

  it('lays an adjective out as a grid, gender across the top and number down the side', () => {
    const chico: Paradigm = {
      word: 'chico',
      kind: 'adj',
      cells: new Map([
        ['m.sg', 'chico'],
        ['f.sg', 'chica'],
        ['m.pl', 'chicos'],
        ['f.pl', 'chicas'],
      ]),
    };
    const card = layParadigm('es', chico, (form) => (form === 'chicas' ? 2 : 0))!.groups[0]!.cards[0]!;
    expect(card.title).toBe('Adjective');
    expect(card.grid!.columns).toEqual(['masculine', 'feminine']);
    expect(card.grid!.rows.map((row) => [row.label, row.cells.map((cell) => cell?.form)])).toEqual([
      ['singular', ['chico', 'chica']],
      ['plural', ['chicos', 'chicas']],
    ]);
    expect(card.cells.find((cell) => cell.form === 'chicas')!.label).toBe('feminine plural');
    expect(card.seen).toBe(1);
  });

  it('gives an adjective with one form for both genders only a singular and a plural row (grande)', () => {
    const grande: Paradigm = { word: 'grande', kind: 'adj', cells: new Map([['m.sg', 'grande'], ['f.sg', 'grande'], ['m.pl', 'grandes'], ['f.pl', 'grandes']]) };
    const grid = layParadigm('es', grande, () => 0)!.groups[0]!.cards[0]!.grid!;
    expect(grid.columns).toEqual(['']);
    expect(grid.rows.map((row) => [row.label, row.cells.map((cell) => cell?.form)])).toEqual([
      ['singular', ['grande']],
      ['plural', ['grandes']],
    ]);
  });

  it('lays a noun out as singular and plural with its articles, a row per gender (casa, chico)', () => {
    const casa: Paradigm = { word: 'casa', kind: 'noun', gender: 'f', cells: new Map([['sg', 'casa'], ['pl', 'casas']]) };
    const card = layParadigm('es', casa, () => 0)!.groups[0]!.cards[0]!;
    expect(card.title).toBe('Noun');
    expect(card.grid!.columns).toEqual(['singular', 'plural']);
    expect(card.grid!.rows.map((row) => [row.label, row.cells.map((cell) => cell?.form)])).toEqual([['la / las', ['casa', 'casas']]]);
    const chico: Paradigm = { word: 'chico', kind: 'noun', gender: 'm', cells: new Map([['sg', 'chico'], ['pl', 'chicos'], ['f.sg', 'chica'], ['f.pl', 'chicas']]) };
    expect(layParadigm('es', chico, () => 0)!.groups[0]!.cards[0]!.grid!.rows.map((row) => row.label)).toEqual(['el / los', 'la / las']);
    expect(layParadigm('es', chico, () => 0)!.total).toBe(4);
  });

  it('has no table for a language without a layout', () => {
    expect(layParadigm('fr', TENER, () => 0)).toBeNull();
  });
});
