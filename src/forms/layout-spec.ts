/**
 * How a language's table of forms is described for Other forms (src/forms/paradigm-layout.ts): groups of cards, each
 * card a list of cells with their labels, or a grid as grammar books print it (number down the side, gender across
 * the top). The cell names are those of the language's table file (tools/build-paradigms.py).
 */
import type { Paradigm } from './paradigms';

export interface GridSpec {
  columns: readonly string[];
  /** Each row's label and, per column, its cell (null: no such form). */
  rows: readonly (readonly [label: string, cells: readonly (string | null)[]])[];
}

export interface CardSpec {
  title: string;
  rows: readonly (readonly [cell: string, label: string, short: string])[];
  grid?: GridSpec;
}

/** A group of cards: a mood or kind of form the reader picks in a row of buttons; a group with no name has no button. */
export interface GroupSpec {
  name: string;
  cards: readonly CardSpec[];
}

/** Per kind of word, its groups. */
export type KindLayouts = Partial<Record<Paradigm['kind'], readonly GroupSpec[]>>;

/** Per kind of word, a grid shaped by the word itself (its gender, its feminine). */
export type KindGrids = Partial<Record<Paradigm['kind'], (paradigm: Paradigm) => CardSpec>>;

/** A grid card, its cells also listed one by one ("feminine plural") for counting and for readers that read cells in order. */
export function gridCard(title: string, grid: GridSpec): CardSpec {
  const rows = grid.rows.flatMap(([row, cells]) =>
    cells.flatMap((cell, i) => (cell === null ? [] : [[cell, [grid.columns[i], row].filter(Boolean).join(' '), row] as const])),
  );
  return { title, rows, grid };
}

/** The pronouns of the six persons, as rows: [label, short label] for 1s, 2s, 3s, 1p, 2p, 3p. */
export type Persons = readonly (readonly [label: string, short: string])[];

/** A tense's rows, one per person: its cells are <prefix>.1s ... <prefix>.3p. */
export function personRows(prefix: string, persons: Persons): CardSpec['rows'] {
  return ['1s', '2s', '3s', '1p', '2p', '3p'].map((person, i) => [`${prefix}.${person}`, persons[i]![0], persons[i]![1]] as const);
}

/** A list card: each row a cell and its label (the short label is the same). */
export function listCard(title: string, rows: readonly (readonly [cell: string, label: string])[]): CardSpec {
  return { title, rows: rows.map(([cell, label]) => [cell, label, label] as const) };
}

/** A grid card whose cells are named <prefix>.<row>.<column> (Russian "nom.m", German "strong.nom.m"). */
export function namedGrid(
  title: string,
  rows: readonly (readonly [key: string, label: string])[],
  columns: readonly (readonly [key: string, label: string])[],
  prefix = '',
): CardSpec {
  return gridCard(title, {
    columns: columns.map(([, label]) => label),
    rows: rows.map(([row, label]) => [label, columns.map(([column]) => `${prefix}${row}.${column}`)] as const),
  });
}

/** An article (Spanish el, la, los, las; 9 Dec): masculine and feminine across the top, singular and plural down. */
export function articleGrid(): CardSpec {
  return gridCard('Article', { columns: ['masculine', 'feminine'], rows: [['singular', ['m.sg', 'f.sg']], ['plural', ['m.pl', 'f.pl']]] });
}
