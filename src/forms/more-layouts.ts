/**
 * Other forms in French, Italian, Portuguese, German, Dutch, Swedish, Danish, English, Russian, Polish, Finnish and
 * Hindi (story CH8): each language's table laid out as its grammar books print it, from the cells of its table file
 * (tools/build-paradigms.py). Labels are the usual English grammar names (Present, Imperfect, nominative) and the
 * language's own pronouns, so the tables read like the ones learners already know.
 */
import type { Paradigm } from './paradigms';
import { articleGrid, gridCard, listCard, namedGrid, personRows, type CardSpec, type GroupSpec, type KindGrids, type KindLayouts, type Persons } from './layout-spec';

/** "masculine" → "Masculine", for a button in a pick-one row. */
const capitalised = (name: string) => name.charAt(0).toUpperCase() + name.slice(1);

/**
 * An adjective's cases for one gender, as rows of cells named <prefix><case>.<gender>; where the accusative of living
 * beings differs (Russian and Polish masculine), two accusative rows.
 */
function caseRows(cases: readonly (readonly [key: string, label: string])[], gender: string, animate: boolean, prefix = ''): [cell: string, label: string][] {
  return cases.flatMap(([key, label]): [string, string][] =>
    key === 'acc' && animate
      ? [
          [`${prefix}acc.${gender}`, 'accusative (inanimate)'],
          [`${prefix}acc.${gender}.anim`, 'accusative (animate)'],
        ]
      : [[`${prefix}${key}.${gender}`, label]],
  );
}

/** A personal pronoun as Scandinavian and Dutch grammars list it: subject, object and possessive (9 Dec). */
const SUBJECT_OBJECT_POSSESSIVE: readonly GroupSpec[] = [
  {
    name: 'Forms',
    cards: [
      listCard('Pronoun', [
        ['subj', 'subject'],
        ['obj', 'object'],
        ['poss', 'possessive'],
      ]),
    ],
  },
];

// ---- French, Italian, Portuguese: the noun and the adjective as Spanish has them ---------------------------------------

/** The singular and plural articles before a noun of each gender, or none where the word's first letters leave them open. */
type Articles = (word: string, gender: 'm' | 'f') => string | null;

/** A Romance adjective: masculine and feminine across the top, singular and plural down the side (one column when the
 * adjective has one form for both genders, as French rapide). */
function romanceAdjective(paradigm: Paradigm): CardSpec {
  const cells = paradigm.cells;
  const oneForm = ['sg', 'pl'].every((n) => !cells.has(`f.${n}`) || cells.get(`f.${n}`) === cells.get(`m.${n}`));
  if (oneForm) return gridCard('Adjective', { columns: [''], rows: [['singular', ['m.sg']], ['plural', ['m.pl']]] });
  return gridCard('Adjective', { columns: ['masculine', 'feminine'], rows: [['singular', ['m.sg', 'f.sg']], ['plural', ['m.pl', 'f.pl']]] });
}

/** A Romance noun: singular and plural across the top, a row per gender named by its articles ("le / les"). */
function romanceNoun(articles: Articles) {
  return (paradigm: Paradigm): CardSpec => {
    const feminine = paradigm.cells.has('f.sg') || paradigm.cells.has('f.pl');
    const label = (gender: 'm' | 'f', word: string) => articles(word, gender) ?? '';
    const rows: [string, string[]][] = feminine
      ? [
          [label('m', paradigm.word), ['sg', 'pl']],
          [label('f', paradigm.cells.get('f.sg') ?? paradigm.word), ['f.sg', 'f.pl']],
        ]
      : [[paradigm.gender === 'm' || paradigm.gender === 'f' ? label(paradigm.gender, paradigm.word) : '', ['sg', 'pl']]];
    return gridCard('Noun', { columns: ['singular', 'plural'], rows });
  };
}

const VOWEL_START = /^[aeiouàâäéèêëîïôöùûüœæ]/iu;

/** French: le / les, la / les, and l' / les before a vowel; none before h, which takes either. */
const frenchArticles: Articles = (word, gender) => {
  if (/^h/iu.test(word)) return null;
  if (VOWEL_START.test(word)) return "l' / les";
  return gender === 'm' ? 'le / les' : 'la / les';
};

/** Italian: il / i, lo / gli (before s and a consonant, z, gn, ps, x, y), l' / gli or l' / le before a vowel, la / le. */
const italianArticles: Articles = (word, gender) => {
  if (gender === 'f') return VOWEL_START.test(word) ? "l' / le" : 'la / le';
  if (VOWEL_START.test(word)) return "l' / gli";
  if (/^(s[^aeiouàèéìòù]|z|gn|ps|x|y|pn)/iu.test(word)) return 'lo / gli';
  return 'il / i';
};

/** Portuguese: o / os, a / as. */
const portugueseArticles: Articles = (_word, gender) => (gender === 'm' ? 'o / os' : 'a / as');

/** The three Romance languages' verbs: moods as groups, a card per tense with a row per person, the infinitive and
 * participles in a group with no name, drawn above the moods. */
function romanceVerb(persons: Persons, tenses: { indicative: [string, string][]; subjunctive: [string, string][] }, imperative: CardSpec, nonFinite: CardSpec): GroupSpec[] {
  return [
    { name: 'Indicative', cards: tenses.indicative.map(([cell, title]) => ({ title, rows: personRows(cell, persons) })) },
    { name: 'Subjunctive', cards: tenses.subjunctive.map(([cell, title]) => ({ title, rows: personRows(cell, persons) })) },
    { name: 'Imperative', cards: [imperative] },
    { name: '', cards: [nonFinite] },
  ];
}

const FRENCH_PERSONS: Persons = [
  ['je', 'je'],
  ['tu', 'tu'],
  ['il, elle, on', 'il'],
  ['nous', 'nous'],
  ['vous', 'vous'],
  ['ils, elles', 'ils'],
];

const FRENCH: KindLayouts = {
  verb: romanceVerb(
    FRENCH_PERSONS,
    {
      indicative: [
        ['ind.pres', 'Present'],
        ['ind.impf', 'Imperfect'],
        ['ind.past', 'Simple past'],
        ['ind.fut', 'Future'],
        ['ind.cond', 'Conditional'],
      ],
      subjunctive: [
        ['sub.pres', 'Present subjunctive'],
        ['sub.impf', 'Imperfect subjunctive'],
      ],
    },
    listCard('Imperative', [
      ['imp.2s', 'tu'],
      ['imp.1p', 'nous'],
      ['imp.2p', 'vous'],
    ]),
    listCard('Infinitive and participles', [
      ['inf', 'infinitive'],
      ['ger', 'present participle'],
      ['part', 'past participle'],
    ]),
  ),
};

const ITALIAN_PERSONS: Persons = [
  ['io', 'io'],
  ['tu', 'tu'],
  ['lui, lei', 'lui'],
  ['noi', 'noi'],
  ['voi', 'voi'],
  ['loro', 'loro'],
];

const ITALIAN: KindLayouts = {
  verb: romanceVerb(
    ITALIAN_PERSONS,
    {
      indicative: [
        ['ind.pres', 'Present'],
        ['ind.impf', 'Imperfect'],
        ['ind.past', 'Simple past'],
        ['ind.fut', 'Future'],
        ['ind.cond', 'Conditional'],
      ],
      subjunctive: [
        ['sub.pres', 'Present subjunctive'],
        ['sub.impf', 'Imperfect subjunctive'],
      ],
    },
    listCard('Imperative', [
      ['imp.2s', 'tu'],
      ['imp.3s', 'Lei'],
      ['imp.1p', 'noi'],
      ['imp.2p', 'voi'],
      ['imp.3p', 'Loro'],
    ]),
    listCard('Infinitive, gerund and participle', [
      ['inf', 'infinitive'],
      ['ger', 'gerund'],
      ['part', 'past participle'],
    ]),
  ),
};

const PORTUGUESE_PERSONS: Persons = [
  ['eu', 'eu'],
  ['tu', 'tu'],
  ['ele, ela, você', 'ele'],
  ['nós', 'nós'],
  ['vós', 'vós'],
  ['eles, elas, vocês', 'eles'],
];

const PORTUGUESE: KindLayouts = {
  verb: romanceVerb(
    PORTUGUESE_PERSONS,
    {
      indicative: [
        ['ind.pres', 'Present'],
        ['ind.pret', 'Preterite'],
        ['ind.impf', 'Imperfect'],
        ['ind.plup', 'Pluperfect'],
        ['ind.fut', 'Future'],
        ['ind.cond', 'Conditional'],
      ],
      subjunctive: [
        ['sub.pres', 'Present subjunctive'],
        ['sub.impf', 'Imperfect subjunctive'],
        ['sub.fut', 'Future subjunctive'],
      ],
    },
    listCard('Imperative', [
      ['imp.2s', 'tu'],
      ['imp.3s', 'você'],
      ['imp.1p', 'nós'],
      ['imp.2p', 'vós'],
      ['imp.3p', 'vocês'],
    ]),
    listCard('Infinitive, gerund and participle', [
      ['inf', 'infinitive'],
      ['ger', 'gerund'],
      ['part', 'past participle'],
    ]),
  ),
};

// ---- German -------------------------------------------------------------------------------------------------------------

const GERMAN_PERSONS: Persons = [
  ['ich', 'ich'],
  ['du', 'du'],
  ['er, sie, es', 'er'],
  ['wir', 'wir'],
  ['ihr', 'ihr'],
  ['sie, Sie', 'sie'],
];

const GERMAN_CASES = [
  ['nom', 'nominative'],
  ['acc', 'accusative'],
  ['dat', 'dative'],
  ['gen', 'genitive'],
] as const;

const GERMAN_GENDERS = [
  ['m', 'masculine'],
  ['f', 'feminine'],
  ['n', 'neuter'],
  ['pl', 'plural'],
] as const;

/**
 * The buttons of the German adjective's genders: the articles every learner pairs with them, which fit four to a
 * 320 px phone where "Masculine, Feminine, Neuter, Plural" are cut off. The cards under them name the gender.
 */
const GERMAN_GENDER_BUTTONS: Record<(typeof GERMAN_GENDERS)[number][0], string> = { m: 'der', f: 'die', n: 'das', pl: 'Plural' };

const GERMAN: KindLayouts = {
  pron: [{ name: 'Forms', cards: [listCard('Pronoun', GERMAN_CASES)] }],
  // The article as the adjective is laid out: a pick-one row of der, die, das, Plural, each a column of cases.
  art: GERMAN_GENDERS.map(([gender, name]) => ({
    name: GERMAN_GENDER_BUTTONS[gender],
    cards: [listCard(capitalised(name), caseRows(GERMAN_CASES, gender, false, 'art.'))],
  })),
  verb: [
    {
      name: 'Indicative',
      cards: [
        { title: 'Present', rows: personRows('ind.pres', GERMAN_PERSONS) },
        { title: 'Simple past', rows: personRows('ind.pret', GERMAN_PERSONS) },
      ],
    },
    {
      name: 'Subjunctive',
      cards: [
        { title: 'Subjunctive I', rows: personRows('sub1', GERMAN_PERSONS) },
        { title: 'Subjunctive II', rows: personRows('sub2', GERMAN_PERSONS) },
      ],
    },
    {
      name: 'Imperative',
      cards: [
        listCard('Imperative', [
          ['imp.2s', 'du'],
          ['imp.2p', 'ihr'],
        ]),
      ],
    },
    {
      name: '',
      cards: [
        listCard('Infinitive and participles', [
          ['inf', 'infinitive'],
          ['part1', 'present participle'],
          ['part2', 'past participle'],
        ]),
      ],
    },
  ],
  noun: [{ name: 'Forms', cards: [namedGrid('Noun', GERMAN_CASES, [['sg', 'singular'], ['pl', 'plural']])] }],
  // A pick-one row of genders, and in each the three declensions as cards of one column: four gender columns don't
  // fit a phone (fit check of story CH8).
  adj: [
    {
      name: '',
      cards: [
        listCard('Comparison', [
          ['pred', 'plain'],
          ['comp', 'comparative'],
          ['sup', 'superlative (am …)'],
        ]),
      ],
    },
    ...GERMAN_GENDERS.map(([gender, name]) => ({
      name: GERMAN_GENDER_BUTTONS[gender],
      cards: [
        ['strong', 'no article'],
        ['weak', 'after der, die, das'],
        ['mixed', 'after ein, kein, mein'],
      ].map(([declension, after]) => listCard(`${capitalised(name)}, ${after}`, caseRows(GERMAN_CASES, gender, false, `${declension}.`))),
    })),
  ],
};

// ---- Dutch, Swedish, Danish, English -----------------------------------------------------------------------------------

const DUTCH: KindLayouts = {
  pron: SUBJECT_OBJECT_POSSESSIVE,
  verb: [
    {
      name: 'Forms',
      cards: [
        listCard('Present', [
          ['pres.1s', 'ik'],
          ['pres.2s', 'jij, u'],
          ['pres.3s', 'hij, zij, het'],
          ['pres.pl', 'wij, jullie, zij'],
        ]),
        listCard('Past', [
          ['past.sg', 'ik, jij, hij'],
          ['past.pl', 'wij, jullie, zij'],
        ]),
        listCard('Imperative', [['imp', 'imperative']]),
      ],
    },
    {
      name: '',
      cards: [
        listCard('Infinitive and participles', [
          ['inf', 'infinitive'],
          ['part.pres', 'present participle'],
          ['part.past', 'past participle'],
        ]),
      ],
    },
  ],
  noun: [
    {
      name: 'Forms',
      cards: [
        listCard('Noun', [
          ['sg', 'singular'],
          ['pl', 'plural'],
          ['dim', 'diminutive'],
        ]),
      ],
    },
  ],
  adj: [
    {
      name: 'Forms',
      cards: [
        listCard('Adjective', [
          ['base', 'plain'],
          ['infl', 'with -e (de, het)'],
          ['part', 'with -s (iets)'],
          ['comp', 'comparative'],
          ['sup', 'superlative'],
        ]),
      ],
    },
  ],
};

/** The Swedish and Danish noun: indefinite and definite down the side, singular and plural across the top. */
const scandinavianNoun = (indefinite: string, definite: string): readonly GroupSpec[] => [
  {
    name: 'Forms',
    cards: [
      gridCard('Noun', {
        columns: ['singular', 'plural'],
        rows: [
          [indefinite, ['indef.sg', 'indef.pl']],
          [definite, ['def.sg', 'def.pl']],
        ],
      }),
    ],
  },
];

const SWEDISH: KindLayouts = {
  pron: SUBJECT_OBJECT_POSSESSIVE,
  verb: [
    {
      name: 'Forms',
      cards: [
        listCard('Active', [
          ['inf', 'infinitive'],
          ['pres', 'present'],
          ['past', 'past'],
          ['sup', 'supine'],
          ['imp', 'imperative'],
        ]),
        listCard('Passive', [
          ['pass.inf', 'infinitive'],
          ['pass.pres', 'present'],
          ['pass.past', 'past'],
          ['pass.sup', 'supine'],
        ]),
        listCard('Participles', [
          ['part.pres', 'present participle'],
          ['part.past', 'past participle'],
        ]),
      ],
    },
  ],
  noun: scandinavianNoun('indefinite (en, ett)', 'definite'),
  adj: [
    {
      name: 'Forms',
      cards: [
        listCard('Adjective', [
          ['base', 'with en'],
          ['neut', 'with ett'],
          ['pl', 'plural'],
          ['def', 'definite (den, det, de)'],
          ['comp', 'comparative'],
          ['sup', 'superlative'],
          ['sup.def', 'superlative, definite'],
        ]),
      ],
    },
  ],
};

// Norwegian Bokmål: as Danish, with the past participle the reader meets after "har" (har kastet), and one passive (kastes).
const NORWEGIAN: KindLayouts = {
  pron: SUBJECT_OBJECT_POSSESSIVE,
  verb: [
    {
      name: 'Forms',
      cards: [
        listCard('Verb', [
          ['inf', 'infinitive'],
          ['pres', 'present'],
          ['past', 'past'],
          ['perf', 'past participle (har …)'],
          ['imp', 'imperative'],
          ['pass', 'passive'],
          ['part.pres', 'present participle'],
        ]),
      ],
    },
  ],
  noun: scandinavianNoun('indefinite (en, ei, et)', 'definite'),
  adj: [
    {
      name: 'Forms',
      cards: [
        listCard('Adjective', [
          ['base', 'with en, ei'],
          ['neut', 'with et'],
          ['def', 'definite (den, det)'],
          ['pl', 'plural'],
          ['comp', 'comparative'],
          ['sup', 'superlative'],
          ['sup.def', 'superlative, definite'],
        ]),
      ],
    },
  ],
};
const DANISH: KindLayouts = {
  pron: SUBJECT_OBJECT_POSSESSIVE,
  verb: [
    {
      name: 'Forms',
      cards: [
        listCard('Active', [
          ['inf', 'infinitive'],
          ['pres', 'present'],
          ['past', 'past'],
          ['imp', 'imperative'],
        ]),
        listCard('Passive', [
          ['pass.inf', 'infinitive'],
          ['pass.pres', 'present'],
          ['pass.past', 'past'],
        ]),
        listCard('Participles', [
          ['part.pres', 'present participle'],
          ['part.past', 'past participle'],
        ]),
      ],
    },
  ],
  noun: scandinavianNoun('indefinite (en, et)', 'definite'),
  adj: [
    {
      name: 'Forms',
      cards: [
        listCard('Adjective', [
          ['base', 'with en'],
          ['neut', 'with et'],
          ['def', 'plural and definite'],
          ['comp', 'comparative'],
          ['sup', 'superlative'],
          ['sup.def', 'superlative, definite'],
        ]),
      ],
    },
  ],
};

const ENGLISH: KindLayouts = {
  verb: [
    {
      name: 'Forms',
      cards: [
        listCard('Verb', [
          ['inf', 'base form'],
          ['3s', 'he, she, it'],
          ['ing', '-ing form'],
          ['past', 'past'],
          ['part', 'past participle'],
        ]),
      ],
    },
  ],
  noun: [
    {
      name: 'Forms',
      cards: [
        listCard('Noun', [
          ['sg', 'singular'],
          ['pl', 'plural'],
        ]),
      ],
    },
  ],
  adj: [
    {
      name: 'Forms',
      cards: [
        listCard('Adjective', [
          ['base', 'plain'],
          ['comp', 'comparative'],
          ['sup', 'superlative'],
        ]),
      ],
    },
  ],
};

// ---- Russian, Ukrainian, Polish -----------------------------------------------------------------------------------------------------

const RUSSIAN_PERSONS: Persons = [
  ['я', 'я'],
  ['ты', 'ты'],
  ['он, она, оно', 'он'],
  ['мы', 'мы'],
  ['вы', 'вы'],
  ['они', 'они'],
];

const RUSSIAN_CASES = [
  ['nom', 'nominative'],
  ['gen', 'genitive'],
  ['dat', 'dative'],
  ['acc', 'accusative'],
  ['ins', 'instrumental'],
  ['prep', 'prepositional'],
] as const;

const SINGULAR_PLURAL = [
  ['sg', 'singular'],
  ['pl', 'plural'],
] as const;

const RUSSIAN: KindLayouts = {
  pron: [{ name: 'Forms', cards: [listCard('Pronoun', RUSSIAN_CASES)] }],
  verb: [
    {
      name: 'Tenses',
      cards: [
        { title: 'Present', rows: personRows('pres', RUSSIAN_PERSONS) },
        // A perfective verb has no present: its forms of the same shape are its future.
        { title: 'Future', rows: personRows('fut', RUSSIAN_PERSONS) },
        listCard('Past', [
          ['past.m', 'он'],
          ['past.f', 'она'],
          ['past.n', 'оно'],
          ['past.pl', 'они'],
        ]),
        listCard('Imperative', [
          ['imp.sg', 'ты'],
          ['imp.pl', 'вы'],
        ]),
      ],
    },
    {
      name: 'Participles',
      cards: [
        listCard('Participles', [
          ['part.act.pres', 'active present'],
          ['part.act.past', 'active past'],
          ['part.pass.pres', 'passive present'],
          ['part.pass.past', 'passive past'],
        ]),
        listCard('Adverbial participles', [
          ['adv.pres', 'present'],
          ['adv.past', 'past'],
        ]),
      ],
    },
    { name: '', cards: [listCard('Infinitive', [['inf', 'infinitive']])] },
  ],
  noun: [{ name: 'Forms', cards: [namedGrid('Noun', RUSSIAN_CASES, SINGULAR_PLURAL)] }],
  // A pick-one row of genders, each a column of cases: four gender columns don't fit a phone.
  adj: [
    ...(
      [
        // The buttons are the pronouns learners pair with the genders: "Masculine, Neuter, Feminine, Plural" are cut
        // off on a 320 px phone. The card under each names the gender.
        ['m', 'masculine', 'он'],
        ['n', 'neuter', 'оно'],
        ['f', 'feminine', 'она'],
        ['pl', 'plural', 'они'],
      ] as const
    ).map(([gender, name, button]) => ({
      name: button,
      cards: [
        listCard(capitalised(name), [...caseRows(RUSSIAN_CASES, gender, gender === 'm' || gender === 'pl'), [`short.${gender}`, 'short form']]),
      ],
    })),
    { name: '', cards: [listCard('Comparison', [['comp', 'comparative']])] },
  ],
};

const UKRAINIAN_PERSONS: Persons = [
  ['я', 'я'],
  ['ти', 'ти'],
  ['він, вона, воно', 'він'],
  ['ми', 'ми'],
  ['ви', 'ви'],
  ['вони', 'вони'],
];

const UKRAINIAN_CASES = [
  ['nom', 'nominative'],
  ['gen', 'genitive'],
  ['dat', 'dative'],
  ['acc', 'accusative'],
  ['ins', 'instrumental'],
  ['loc', 'locative'],
  ['voc', 'vocative'],
] as const;

const UKRAINIAN: KindLayouts = {
  pron: [{ name: 'Forms', cards: [listCard('Pronoun', UKRAINIAN_CASES.slice(0, 6))] }],
  verb: [
    {
      name: 'Tenses',
      cards: [
        { title: 'Present', rows: personRows('pres', UKRAINIAN_PERSONS) },
        // A perfective verb has no present; an imperfective one also has a future of one word (говоритиму).
        { title: 'Future', rows: personRows('fut', UKRAINIAN_PERSONS) },
        listCard('Past', [
          ['past.m', 'він'],
          ['past.f', 'вона'],
          ['past.n', 'воно'],
          ['past.pl', 'вони'],
        ]),
        listCard('Imperative', [
          ['imp.2s', 'ти'],
          ['imp.1p', 'ми'],
          ['imp.2p', 'ви'],
        ]),
      ],
    },
    {
      name: 'Participles',
      cards: [
        listCard('Participles', [
          ['part.act', 'active'],
          ['part.pass', 'passive'],
        ]),
        listCard('Adverbial participles', [
          ['adv.pres', 'present'],
          ['adv.past', 'past'],
        ]),
      ],
    },
    { name: '', cards: [listCard('Infinitive', [['inf', 'infinitive']])] },
  ],
  noun: [{ name: 'Forms', cards: [namedGrid('Noun', UKRAINIAN_CASES, SINGULAR_PLURAL)] }],
  adj: [
    ...(
      [
        // The pronouns learners pair with the genders, as Russian's buttons are.
        ['m', 'masculine', 'він'],
        ['n', 'neuter', 'воно'],
        ['f', 'feminine', 'вона'],
        ['pl', 'plural', 'вони'],
      ] as const
    ).map(([gender, name, button]) => ({
      name: button,
      cards: [listCard(capitalised(name), caseRows(UKRAINIAN_CASES.slice(0, 6), gender, gender === 'm' || gender === 'pl'))],
    })),
    {
      name: '',
      cards: [
        listCard('Comparison', [
          ['comp', 'comparative'],
          ['sup', 'superlative'],
        ]),
      ],
    },
  ],
};

const POLISH_PERSONS: Persons = [
  ['ja', 'ja'],
  ['ty', 'ty'],
  ['on, ona, ono', 'on'],
  ['my', 'my'],
  ['wy', 'wy'],
  ['oni, one', 'oni'],
];

const POLISH_CASES = [
  ['nom', 'nominative'],
  ['gen', 'genitive'],
  ['dat', 'dative'],
  ['acc', 'accusative'],
  ['ins', 'instrumental'],
  ['loc', 'locative'],
  ['voc', 'vocative'],
] as const;

const POLISH: KindLayouts = {
  pron: [{ name: 'Forms', cards: [listCard('Pronoun', POLISH_CASES.slice(0, 6))] }],
  verb: [
    {
      name: 'Present',
      cards: [
        { title: 'Present', rows: personRows('pres', POLISH_PERSONS) },
        // A perfective verb has no present: its forms of the same shape are its future.
        { title: 'Future', rows: personRows('fut', POLISH_PERSONS) },
        listCard('Imperative', [
          ['imp.2s', 'ty'],
          ['imp.1p', 'my'],
          ['imp.2p', 'wy'],
        ]),
      ],
    },
    {
      // One column per card: three gender columns don't fit a phone.
      name: 'Past',
      cards: [
        listCard('Past, masculine', [
          ['past.1m', 'ja'],
          ['past.2m', 'ty'],
          ['past.3m', 'on'],
        ]),
        listCard('Past, feminine', [
          ['past.1f', 'ja'],
          ['past.2f', 'ty'],
          ['past.3f', 'ona'],
        ]),
        listCard('Past, neuter', [['past.3n', 'ono']]),
        listCard('Past, plural (oni)', [
          ['past.1v', 'my'],
          ['past.2v', 'wy'],
          ['past.3v', 'oni'],
        ]),
        listCard('Past, plural (one)', [
          ['past.1nv', 'my'],
          ['past.2nv', 'wy'],
          ['past.3nv', 'one'],
        ]),
      ],
    },
    {
      name: 'Participles',
      cards: [
        listCard('Participles', [
          ['part.act', 'active'],
          ['part.pass', 'passive'],
          ['adv.pres', 'adverbial, present'],
          ['adv.past', 'adverbial, past'],
          ['noun', 'verbal noun'],
        ]),
      ],
    },
    { name: '', cards: [listCard('Infinitive', [['inf', 'infinitive']])] },
  ],
  noun: [{ name: 'Forms', cards: [namedGrid('Noun', POLISH_CASES, SINGULAR_PLURAL)] }],
  adj: [
    ...(
      [
        // The pronouns learners pair with the genders, as Russian's buttons are.
        ['m', 'masculine', 'on'],
        ['f', 'feminine', 'ona'],
        ['n', 'neuter', 'ono'],
      ] as const
    ).map(([gender, name, button]) => ({
      name: button,
      cards: [listCard(capitalised(name), caseRows(POLISH_CASES.slice(0, 6), gender, gender === 'm'))],
    })),
    { name: 'oni', cards: [namedGrid('Plural', POLISH_CASES.slice(0, 6), [['v', 'virile'], ['nv', 'non-virile']])] },
    {
      name: '',
      cards: [
        listCard('Comparison', [
          ['comp', 'comparative'],
          ['sup', 'superlative'],
        ]),
      ],
    },
  ],
};

// ---- Finnish ----------------------------------------------------------------------------------------------------------

const FINNISH_PERSONS: Persons = [
  ['minä', 'minä'],
  ['sinä', 'sinä'],
  ['hän', 'hän'],
  ['me', 'me'],
  ['te', 'te'],
  ['he', 'he'],
];

const FINNISH_CASES = [
  ['nom', 'nominative'],
  ['gen', 'genitive'],
  ['part', 'partitive'],
  ['ine', 'inessive (in)'],
  ['ela', 'elative (out of)'],
  ['ill', 'illative (into)'],
  ['ade', 'adessive (on, at)'],
  ['abl', 'ablative (off, from)'],
  ['all', 'allative (onto, to)'],
  ['ess', 'essive (as)'],
  ['tra', 'translative (becoming)'],
] as const;

const FINNISH_CASE_TABLE: readonly GroupSpec[] = [{ name: 'Forms', cards: [namedGrid('Cases', FINNISH_CASES, SINGULAR_PLURAL)] }];

const FINNISH: KindLayouts = {
  pron: FINNISH_CASE_TABLE,
  verb: [
    {
      name: 'Tenses',
      cards: [
        { title: 'Present', rows: [...personRows('pres', FINNISH_PERSONS), ['pres.pass', 'passive', 'passive'] as const] },
        { title: 'Past', rows: [...personRows('past', FINNISH_PERSONS), ['past.pass', 'passive', 'passive'] as const] },
        { title: 'Conditional', rows: personRows('cond', FINNISH_PERSONS) },
        listCard('Imperative', [
          ['imp.2s', 'sinä'],
          ['imp.2p', 'te'],
        ]),
      ],
    },
    {
      name: 'Participles',
      cards: [
        listCard('Participles', [
          ['part.pres', 'active present'],
          ['part.past', 'active past'],
          ['part.pass.pres', 'passive present'],
          ['part.pass.past', 'passive past'],
        ]),
      ],
    },
    { name: '', cards: [listCard('Infinitive', [['inf1', 'infinitive']])] },
  ],
  noun: FINNISH_CASE_TABLE,
  adj: FINNISH_CASE_TABLE,
};

// ---- Hindi --------------------------------------------------------------------------------------------------------------

const MASCULINE_FEMININE = [
  ['m', 'masculine'],
  ['f', 'feminine'],
] as const;

/** A Hindi participle by gender and number: masculine and feminine across the top, singular and plural down the side. */
const hindiGenderGrid = (title: string, prefix: string): CardSpec =>
  gridCard(title, {
    columns: ['masculine', 'feminine'],
    rows: [
      ['singular', [`${prefix}.m.sg`, `${prefix}.f.sg`]],
      ['plural', [`${prefix}.m.pl`, `${prefix}.f.pl`]],
    ],
  });

const HINDI: KindLayouts = {
  verb: [
    {
      name: 'Tenses',
      cards: [
        // Only होना has these two (है, था): the commonest words of a Hindi book (9 Dec). Other verbs show none.
        listCard('Present', [
          ['pres.1s', 'मैं'],
          ['pres.3s', 'वह, तू'],
          ['pres.2p', 'तुम'],
          ['pres.3p', 'हम, वे, आप'],
        ]),
        hindiGenderGrid('Past', 'past'),
        hindiGenderGrid('Habitual', 'hab'),
        hindiGenderGrid('Perfective', 'perf'),
        namedGrid(
          'Future',
          [
            ['1s', 'मैं'],
            ['3s', 'वह'],
            ['2p', 'तुम'],
            ['3p', 'वे, आप'],
          ],
          MASCULINE_FEMININE,
          'fut.',
        ),
      ],
    },
    {
      name: 'Requests',
      cards: [
        listCard('Subjunctive', [
          ['sub.1s', 'मैं'],
          ['sub.3s', 'वह'],
          ['sub.2p', 'तुम'],
          ['sub.3p', 'वे, आप'],
        ]),
        listCard('Imperative', [
          ['imp.intimate', 'तू'],
          ['imp.familiar', 'तुम'],
          ['imp.polite', 'आप'],
        ]),
      ],
    },
    {
      name: '',
      cards: [
        listCard('Infinitive and stem', [
          ['inf', 'infinitive'],
          ['inf.obl', 'infinitive, oblique'],
          ['stem', 'stem'],
          ['conj', 'having done (-kar)'],
        ]),
      ],
    },
  ],
  noun: [
    {
      name: 'Forms',
      cards: [
        namedGrid(
          'Noun',
          [
            ['dir', 'direct'],
            ['obl', 'oblique'],
            ['voc', 'vocative'],
          ],
          SINGULAR_PLURAL,
        ),
      ],
    },
  ],
  adj: [
    {
      name: 'Forms',
      cards: [
        // Not only adjectives: का, अपना and ऐसा change the same way (9 Dec).
        gridCard('By gender and number', {
          columns: ['masculine', 'feminine'],
          rows: [
            ['singular', ['dir.m.sg', 'dir.f.sg']],
            ['plural', ['dir.m.pl', 'dir.f.pl']],
            ['oblique singular', ['obl.m.sg', 'obl.f.sg']],
            ['oblique plural', ['obl.m.pl', 'obl.f.pl']],
          ],
        }),
      ],
    },
  ],
  // Pronouns (9 Dec): each case with the word after it, then the genitive, which changes as an adjective does.
  pron: [
    {
      name: 'Cases',
      cards: [
        namedGrid(
          'Pronoun',
          [
            ['dir', 'direct'],
            ['obl', 'oblique'],
            ['erg', 'with ने'],
            ['dat', 'to'],
            ['dat.ko', 'to (को)'],
            ['se', 'from, with (से)'],
            ['in', 'in (में)'],
            ['on', 'on (पर)'],
          ],
          SINGULAR_PLURAL,
        ),
      ],
    },
    {
      name: 'Whose',
      cards: [
        namedGrid(
          'Whose (का, के, की)',
          [
            ['gen', 'masculine'],
            ['gen.e', 'masculine plural, oblique'],
            ['gen.i', 'feminine'],
          ],
          SINGULAR_PLURAL,
        ),
      ],
    },
  ],
};

/** Turkish (9 Dec 2026): the persons by their pronouns. */
const TURKISH_PERSONS: Persons = [
  ['ben', 'ben'],
  ['sen', 'sen'],
  ['o', 'o'],
  ['biz', 'biz'],
  ['siz', 'siz'],
  ['onlar', 'onlar'],
];

const TURKISH_CASES = [
  ['nom', 'nominative'],
  ['acc', 'accusative (the …)'],
  ['dat', 'dative (to)'],
  ['loc', 'locative (in, at)'],
  ['abl', 'ablative (from)'],
  ['gen', 'genitive (of)'],
] as const;

/** Turkish verbs: the tenses a story uses, then their negatives; nouns: cases, then "my, your, his…". */
const TURKISH: KindLayouts = {
  verb: [
    {
      name: 'Tenses',
      cards: [
        { title: 'Present (-iyor)', rows: personRows('pres', TURKISH_PERSONS) },
        { title: 'Past (-di)', rows: personRows('past', TURKISH_PERSONS) },
        { title: 'Future', rows: personRows('fut', TURKISH_PERSONS) },
        { title: 'Habitual (-ir)', rows: personRows('aor', TURKISH_PERSONS) },
        { title: 'Reported past (-miş)', rows: personRows('inf', TURKISH_PERSONS) },
      ],
    },
    {
      name: 'Must, if, let',
      cards: [
        { title: 'Must', rows: personRows('nec', TURKISH_PERSONS) },
        { title: 'If', rows: personRows('cond', TURKISH_PERSONS) },
        { title: 'Let', rows: personRows('opt', TURKISH_PERSONS) },
      ],
    },
    {
      name: 'Not',
      cards: [
        { title: 'Present, not', rows: personRows('neg.pres', TURKISH_PERSONS) },
        { title: 'Past, not', rows: personRows('neg.past', TURKISH_PERSONS) },
        { title: 'Future, not', rows: personRows('neg.fut', TURKISH_PERSONS) },
        { title: 'Habitual, not', rows: personRows('neg.aor', TURKISH_PERSONS) },
      ],
    },
    { name: '', cards: [listCard('Infinitive', [['inf', 'infinitive']])] },
  ],
  noun: [
    {
      name: 'Cases',
      cards: [namedGrid('Noun', TURKISH_CASES, SINGULAR_PLURAL)],
    },
    {
      name: 'My, your, his',
      cards: [
        listCard('Whose', [
          ['poss.1s', 'my'],
          ['poss.2s', 'your'],
          ['poss.3s', 'his, her, its'],
          ['poss.1p', 'our'],
          ['poss.2p', 'your (plural)'],
          ['poss.3p', 'their'],
        ]),
        listCard('His, her, its, by case', [
          ['poss3.acc', 'accusative (the …)'],
          ['poss3.dat', 'dative (to)'],
          ['poss3.loc', 'locative (in, at)'],
          ['poss3.abl', 'ablative (from)'],
          ['poss3.gen', 'genitive (of)'],
        ]),
      ],
    },
  ],
};

/** Arabic (17 Dec 2026): the 13 persons of a grammar book, by their pronouns. */
const ARABIC_PERSONS = [
  ['1s', 'أنا'],
  ['2ms', 'أنتَ'],
  ['2fs', 'أنتِ'],
  ['3ms', 'هو'],
  ['3fs', 'هي'],
  ['2d', 'أنتما'],
  ['3md', 'هما (masculine)'],
  ['3fd', 'هما (feminine)'],
  ['1p', 'نحن'],
  ['2mp', 'أنتم'],
  ['2fp', 'أنتنّ'],
  ['3mp', 'هم'],
  ['3fp', 'هنّ'],
] as const;

const ARABIC_COMMANDS = new Set(['2ms', '2fs', '2d', '2mp', '2fp']);

function arabicPersons(prefix: string, only?: ReadonlySet<string>): CardSpec['rows'] {
  return ARABIC_PERSONS.filter(([person]) => !only || only.has(person)).map(([person, label]) => [`${prefix}.${person}`, label, label] as const);
}

const ARABIC_NUMBERS = [
  ['sg', 'one'],
  ['du', 'two'],
  ['pl', 'more than two'],
] as const;

/** Arabic verbs: past, present, the present after أن, لن and لم, commands; nouns and adjectives by number (and gender). */
const ARABIC: KindLayouts = {
  verb: [
    {
      name: 'Past and present',
      cards: [
        { title: 'Past', rows: arabicPersons('past') },
        { title: 'Present', rows: arabicPersons('pres') },
      ],
    },
    {
      name: 'After أن, لن, لم',
      cards: [
        { title: 'After أن and لن (subjunctive)', rows: arabicPersons('subj') },
        { title: 'After لم (jussive)', rows: arabicPersons('juss') },
      ],
    },
    { name: 'Commands', cards: [{ title: 'Commands', rows: arabicPersons('imp', ARABIC_COMMANDS) }] },
    {
      name: 'Other forms',
      cards: [
        listCard('Other forms', [
          ['part.act', 'active participle (doing)'],
          ['part.pass', 'passive participle (done)'],
          ['vn', 'verbal noun'],
          ['pass.past', 'passive, past (it was …)'],
          ['pass.pres', 'passive, present (it is …)'],
        ]),
      ],
    },
  ],
  noun: [
    {
      name: '',
      cards: [
        namedGrid('Noun', ARABIC_NUMBERS, [
          ['indef', 'a …'],
          ['def', 'the … (ال)'],
        ]),
        listCard('As the subject', [
          ['du.nom', 'two'],
          ['pl.nom', 'more than two'],
        ]),
      ],
    },
  ],
  adj: [
    {
      name: '',
      cards: [
        namedGrid('Adjective', ARABIC_NUMBERS.map(([key, label]) => [key, label] as const), [
          ['m', 'masculine'],
          ['f', 'feminine'],
        ]),
        listCard('As the subject', [
          ['du.m.nom', 'two, masculine'],
          ['du.f.nom', 'two, feminine'],
          ['pl.m.nom', 'more than two, masculine'],
        ]),
        listCard('Comparative', [['elative', 'more …, most …']]),
      ],
    },
  ],
};

/** Per language, the groups of cards of each kind of word. */
export const MORE_LAYOUTS: Readonly<Record<string, KindLayouts>> = {
  fr: FRENCH,
  it: ITALIAN,
  pt: PORTUGUESE,
  de: GERMAN,
  nl: DUTCH,
  sv: SWEDISH,
  da: DANISH,
  nb: NORWEGIAN,
  en: ENGLISH,
  ru: RUSSIAN,
  uk: UKRAINIAN,
  pl: POLISH,
  fi: FINNISH,
  hi: HINDI,
  tr: TURKISH,
  ar: ARABIC,
};

/** Per language, the nouns and adjectives drawn as one grid shaped by the word (its gender, its feminine). */
export const MORE_GRIDS: Readonly<Record<string, KindGrids>> = {
  fr: { adj: romanceAdjective, noun: romanceNoun(frenchArticles), art: articleGrid },
  it: { adj: romanceAdjective, noun: romanceNoun(italianArticles), art: articleGrid },
  pt: { adj: romanceAdjective, noun: romanceNoun(portugueseArticles), art: articleGrid },
};

