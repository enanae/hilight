/**
 * How Other forms lays a word's table out (story VT15, VT6): in the layout learners know from grammar books. A
 * verb's tenses come in three groups the reader picks between (Indicative, Subjunctive, Other), each tense a card with
 * one row per person; a noun or adjective is one small table of number and gender. Each cell says whether its form is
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

export interface LaidCard {
  title: string;
  cells: LaidCell[];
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
}

interface CardSpec {
  title: string;
  rows: readonly (readonly [cell: string, label: string, short: string])[];
}

const PERSON_ROWS = (prefix: string): CardSpec['rows'] => [
  [`${prefix}.1s`, 'yo', 'yo'],
  [`${prefix}.2s`, 'tú', 'tú'],
  [`${prefix}.3s`, 'él, ella, usted', 'él'],
  [`${prefix}.1p`, 'nosotros', 'nosotros'],
  [`${prefix}.2p`, 'vosotros', 'vosotros'],
  [`${prefix}.3p`, 'ellos, ellas, ustedes', 'ellos'],
];

/** Per language and kind of word, the groups of cards. */
const LAYOUTS: Record<string, Partial<Record<Paradigm['kind'], readonly { name: string; cards: readonly CardSpec[] }[]>>> = {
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
        name: 'Other',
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
    noun: [
      {
        name: 'Forms',
        cards: [
          {
            title: 'Number and gender',
            rows: [
              ['sg', 'singular', 'singular'],
              ['pl', 'plural', 'plural'],
              ['f.sg', 'feminine singular', 'fem. singular'],
              ['f.pl', 'feminine plural', 'fem. plural'],
            ],
          },
        ],
      },
    ],
    adj: [
      {
        name: 'Forms',
        cards: [
          {
            title: 'Number and gender',
            rows: [
              ['m.sg', 'masculine singular', 'masc. singular'],
              ['f.sg', 'feminine singular', 'fem. singular'],
              ['m.pl', 'masculine plural', 'masc. plural'],
              ['f.pl', 'feminine plural', 'fem. plural'],
            ],
          },
        ],
      },
    ],
  },
};

/** The table laid out for the language, or null when the language has no layout for this kind of word. */
export function layParadigm(language: string, paradigm: Paradigm, metCount: (form: string) => number): LaidTable | null {
  const layout = LAYOUTS[language]?.[paradigm.kind];
  if (!layout) return null;
  const metForms = new Set<string>();
  const groups = layout
    .map((group) => ({
      name: group.name,
      cards: group.cards
        .map((card) => {
          const cells = card.rows.flatMap(([cell, label, short]) => {
            const form = paradigm.cells.get(cell);
            if (form === undefined) return [];
            const met = metCount(form);
            if (met > 0) metForms.add(form);
            return [{ label, short, form, met }];
          });
          return { title: card.title, cells, seen: new Set(cells.filter((c) => c.met > 0).map((c) => c.form)).size };
        })
        .filter((card) => card.cells.length > 0),
    }))
    .filter((group) => group.cards.length > 0);
  return groups.length > 0 ? { groups, seen: metForms.size } : null;
}
