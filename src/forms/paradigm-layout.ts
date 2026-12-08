/**
 * How Other forms lays a word's table out (story VT15, VT6): in the layout learners know from grammar books. A
 * verb's tenses come in three groups the reader picks between (Indicative, Subjunctive, Other), each tense a card with
 * one row per person; a noun or adjective is one small grid, number down the side and gender across the top, as
 * grammar books print it. Each cell says whether its form is
 * met in the book, so that met forms can wear their highlight and open their sentences.
 */
import type { Paradigm } from './paradigms';

export interface LaidCell {
  /** The row's label: a person ("yo"), a number or gender ("plural"), or a form's name ("gerund"). */
  label: string;
  /** The same label, short, for a grid with the tenses side by side ("él"). */
  short: string;
  form: string;
  /** How often the form comes up in the book (0: not met). */
  met: number;
}

/** A card drawn as a grid: gender across the top, number down the side ("chico | chica" over "chicos | chicas"). */
export interface LaidGrid {
  /** The column heads; one empty head when the word has one column only (a noun with no feminine). */
  columns: string[];
  rows: { label: string; cells: (LaidCell | null)[] }[];
}

export interface LaidCard {
  title: string;
  cells: LaidCell[];
  /** Set when the card is a grid rather than one row per person. */
  grid?: LaidGrid;
  /** How many of its forms are met in the book. */
  seen: number;
}

export interface LaidGroup {
  name: string;
  cards: LaidCard[];
}

export interface LaidTable {
  groups: LaidGroup[];
  /** The different forms met in the book, over the whole table. */
  seen: number;
  /** The different forms in the whole table. */
  total: number;
}

interface GridSpec {
  columns: readonly string[];
  /** Each row's label and, per column, its cell (null: no such form). */
  rows: readonly (readonly [label: string, cells: readonly (string | null)[]])[];
}

interface CardSpec {
  title: string;
  rows: readonly (readonly [cell: string, label: string, short: string])[];
  grid?: GridSpec;
}

/** A grid card, its cells also listed one by one ("feminine plural") for counting and for readers that read cells in order. */
function gridCard(title: string, grid: GridSpec): CardSpec {
  const rows = grid.rows.flatMap(([row, cells]) =>
    cells.flatMap((cell, i) => (cell === null ? [] : [[cell, [grid.columns[i], row].filter(Boolean).join(' '), row] as const])),
  );
  return { title, rows, grid };
}

/** The Spanish adjective (VT17): masculine and feminine across the top, singular and plural down the side; one with
 * a single form for both genders (grande, feliz) only a singular and a plural row. */
function spanishAdjective(paradigm: Paradigm): CardSpec {
  const cells = paradigm.cells;
  const oneForm = ['sg', 'pl'].every((n) => !cells.has(`f.${n}`) || cells.get(`f.${n}`) === cells.get(`m.${n}`));
  if (oneForm) return gridCard('Adjective', { columns: [''], rows: [['singular', ['m.sg']], ['plural', ['m.pl']]] });
  return gridCard('Adjective', { columns: ['masculine', 'feminine'], rows: [['singular', ['m.sg', 'f.sg']], ['plural', ['m.pl', 'f.pl']]] });
}

const SPANISH_ARTICLES = { m: 'el / los', f: 'la / las', mf: 'el, la / los, las' } as const;

/** The Spanish noun (VT17): singular and plural across the top, a row per gender named by its articles ("el / los");
 * a noun with a feminine of its own (chico, chica) has both rows. */
function spanishNoun(paradigm: Paradigm): CardSpec {
  const feminine = paradigm.cells.has('f.sg') || paradigm.cells.has('f.pl');
  const rows: [string, string[]][] = feminine
    ? [
        [SPANISH_ARTICLES.m, ['sg', 'pl']],
        [SPANISH_ARTICLES.f, ['f.sg', 'f.pl']],
      ]
    : [[paradigm.gender ? SPANISH_ARTICLES[paradigm.gender] : '', ['sg', 'pl']]];
  return gridCard('Noun', { columns: ['singular', 'plural'], rows });
}

/** Per language, the grid of a noun or an adjective, shaped by the word itself (its gender, its feminine). */
const GRIDS: Record<string, Partial<Record<Paradigm['kind'], (paradigm: Paradigm) => CardSpec>>> = {
  es: { adj: spanishAdjective, noun: spanishNoun },
};

const PERSON_ROWS = (prefix: string): CardSpec['rows'] => [
  [`${prefix}.1s`, 'yo', 'yo'],
  [`${prefix}.2s`, 'tú', 'tú'],
  [`${prefix}.3s`, 'él, ella, usted', 'él'],
  [`${prefix}.1p`, 'nosotros', 'nosotros'],
  [`${prefix}.2p`, 'vosotros', 'vosotros'],
  [`${prefix}.3p`, 'ellos, ellas, ustedes', 'ellos'],
];

/** Korean speech levels, as rows: plain (한다, books and diaries), casual (해), polite (해요), formal (합니다). */
const KOREAN_LEVELS = ['plain', 'casual', 'polite', 'formal'] as const;

/** A Korean grid: a row per speech level, a column per tense or kind of sentence. */
function koreanGrid(title: string, columns: readonly (readonly [cell: string, head: string])[]): CardSpec {
  return gridCard(title, {
    columns: columns.map(([, head]) => head),
    rows: KOREAN_LEVELS.map((level) => [level, columns.map(([cell]) => `${cell}.${level}`)] as const),
  });
}

/** Korean (8 Dec 2026): verbs and adjectives by speech level and kind of sentence; nouns with their particles. */
const KOREAN: Partial<Record<Paradigm['kind'], readonly { name: string; cards: readonly CardSpec[] }[]>> = {
  verb: [
    {
      name: 'Statements',
      cards: [
        koreanGrid('Statements', [
          ['st.now', 'now'],
          ['st.past', 'past'],
          ['st.will', 'will'],
        ]),
      ],
    },
    {
      name: 'Questions',
      cards: [
        koreanGrid('Questions', [
          ['q.now', 'now'],
          ['q.past', 'past'],
        ]),
      ],
    },
    {
      name: 'Other forms',
      cards: [
        { title: 'Dictionary form', rows: [['dict', 'as in a dictionary', 'dictionary']] },
        koreanGrid('Commands', [
          ['cmd', 'do it'],
          ['lets', 'let’s'],
        ]),
        {
          title: 'Joining two parts of a sentence',
          rows: [
            ['and', 'and', 'and'],
            ['so', 'and so, and then', 'so'],
            ['because', 'because', 'because'],
            ['but', 'but', 'but'],
            ['while', 'and, but', 'while'],
            ['if', 'if', 'if'],
            ['must', 'only if', 'only if'],
            ['to', 'in order to', 'to'],
          ],
        },
        {
          title: 'Before a noun',
          rows: [
            ['mod.now', 'now', 'now'],
            ['mod.past', 'past', 'past'],
            ['mod.will', 'will', 'will'],
          ],
        },
        { title: 'As a noun', rows: [['noun', 'the doing of it', 'noun']] },
      ],
    },
  ],
  noun: [
    {
      name: 'Forms',
      cards: [
        {
          title: 'With particles',
          rows: [
            ['topic', 'as for', 'topic'],
            ['subject', 'subject', 'subject'],
            ['object', 'object', 'object'],
            ['of', 'of', 'of'],
            ['at', 'at, to', 'at'],
            ['in', 'in, from', 'in'],
            ['toward', 'toward, by', 'toward'],
            ['with', 'and, with', 'with'],
            ['also', 'also', 'also'],
            ['only', 'only', 'only'],
            ['to', 'to (someone)', 'to'],
          ],
        },
      ],
    },
  ],
};

/** Per language and kind of word, the groups of cards. */
const LAYOUTS: Record<string, Partial<Record<Paradigm['kind'], readonly { name: string; cards: readonly CardSpec[] }[]>>> = {
  ko: KOREAN,
  es: {
    verb: [
      {
        name: 'Indicative',
        cards: [
          { title: 'Present', rows: PERSON_ROWS('ind.pres') },
          { title: 'Preterite', rows: PERSON_ROWS('ind.pret') },
          { title: 'Imperfect', rows: PERSON_ROWS('ind.impf') },
          { title: 'Future', rows: PERSON_ROWS('ind.fut') },
          { title: 'Conditional', rows: PERSON_ROWS('ind.cond') },
        ],
      },
      {
        name: 'Subjunctive',
        cards: [
          { title: 'Present subjunctive', rows: PERSON_ROWS('sub.pres') },
          { title: 'Imperfect subjunctive', rows: PERSON_ROWS('sub.impf') },
        ],
      },
      {
        name: 'Imperative',
        cards: [
          {
            title: 'Imperative',
            rows: [
              ['imp.2s', 'tú', 'tú'],
              ['imp.3s', 'usted', 'usted'],
              ['imp.1p', 'nosotros', 'nosotros'],
              ['imp.2p', 'vosotros', 'vosotros'],
              ['imp.3p', 'ustedes', 'ustedes'],
            ],
          },
        ],
      },
      // The verb's own forms, drawn above the moods as conjugation tables print them (WordSheet.tsx): a group with no name has no tab.
      {
        name: '',
        cards: [
          {
            title: 'Infinitive, gerund and participle',
            rows: [
              ['inf', 'infinitive', 'infinitive'],
              ['ger', 'gerund', 'gerund'],
              ['part', 'past participle', 'participle'],
            ],
          },
        ],
      },
    ],
  },
};

/** The table laid out for the language, or null when the language has no layout for this kind of word. */
export function layParadigm(language: string, paradigm: Paradigm, metCount: (form: string) => number): LaidTable | null {
  const grid = GRIDS[language]?.[paradigm.kind];
  const layout = grid ? [{ name: 'Forms', cards: [grid(paradigm)] }] : LAYOUTS[language]?.[paradigm.kind];
  if (!layout) return null;
  const metForms = new Set<string>();
  const allForms = new Set<string>();
  const groups = layout
    .map((group) => ({
      name: group.name,
      cards: group.cards
        .map((card) => {
          const cells = card.rows.flatMap(([cell, label, short]) => {
            const form = paradigm.cells.get(cell);
            if (form === undefined) return [];
            const met = metCount(form);
            allForms.add(form);
            if (met > 0) metForms.add(form);
            return [{ label, short, form, met }];
          });
          const seen = new Set(cells.filter((c) => c.met > 0).map((c) => c.form)).size;
          return {
            title: card.title,
            cells,
            seen,
            ...(card.grid ? { grid: layGrid(card.grid, cells, card.rows) } : {}),
          };
        })
        .filter((card) => card.cells.length > 0),
    }))
    .filter((group) => group.cards.length > 0);
  return groups.length > 0 ? { groups, seen: metForms.size, total: allForms.size } : null;
}

/** The grid of a card, from the cells found: a column with no form at all (a noun with no feminine) is left out. */
function layGrid(spec: GridSpec, cells: LaidCell[], rows: CardSpec['rows']): LaidGrid {
  const byCell = new Map<string, LaidCell>();
  for (const [cell, label] of rows) {
    const found = cells.find((c) => c.label === label);
    if (found) byCell.set(cell, found);
  }
  const keep = spec.columns.map((_, i) => spec.rows.some(([, row]) => row[i] !== null && byCell.has(row[i]!)));
  const columns = spec.columns.filter((_, i) => keep[i]);
  return {
    columns: columns.length === 1 ? [''] : columns,
    rows: spec.rows
      .map(([label, row]) => ({
        label,
        cells: row.filter((_, i) => keep[i]).map((cell) => (cell === null ? null : (byCell.get(cell) ?? null))),
      }))
      .filter((row) => row.cells.some((cell) => cell !== null)),
  };
}
