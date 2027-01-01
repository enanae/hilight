// @vitest-environment node
import { describe, expect, it } from 'vitest';
import {
  answer,
  cardSentences,
  carriedOn,
  replaceShown,
  SOURCES,
  cutOut,
  skipName,
  knownWhenHarder,
  sourcesWithWords,
  startSort,
  timesAhead,
  undo,
  wordsLeft,
  wordsOf,
  writtenAs,
  type Before,
  type Outcome,
  type PileFacts,
  type Sort,
  type SortItem,
} from '../src/pile/pile';
import { countsAround, type Around } from '../src/pile/scan';
import { countedIn, readOf } from './read-of';
import { KNOWN, UNKNOWN, type Level } from '../src/types';

function facts(over: Partial<Omit<PileFacts, 'counts'>> & { counts: Record<string, Partial<Around>> }): PileFacts {
  const counts = new Map(Object.entries(over.counts).map(([w, c]) => [w, { met: 0, ahead: 0, soon: 0, ...c }]));
  return {
    looked: () => 0,
    level: () => UNKNOWN,
    outside: () => false,
    marked: [],
    ...over,
    counts,
  };
}

const item = (word: string): SortItem => ({ word, met: 3, ahead: 1, looked: 0, sentence: `Un ${word} aquí.`, moreSentences: [] });

function sortOf(...words: string[]): Sort {
  return startSort('es', 'book-1', 'came-back', words.map(item));
}

const LEARNING: Level = 1;
const known: Outcome = { level: KNOWN };
const learning: Outcome = { level: LEARNING };
const unknown: Outcome = { level: UNKNOWN };
const none: Before = { level: UNKNOWN, name: false, skip: false };

/** A sort whose first words got these answers. */
const answered = (sort: Sort, ...given: Outcome[]): Sort => given.reduce((now, one) => answer(now, one, none), sort);

describe('the pile (SP3)', () => {
  it('offers the unknown words met three times or more, most met first', () => {
    const f = facts({ counts: { ratón: { met: 6 }, diente: { met: 3 }, casa: { met: 2 }, pie: { met: 9 } }, level: (w) => (w === 'pie' ? (2 as Level) : UNKNOWN) });
    expect(wordsOf('came-back', f).map((c) => c.word)).toEqual(['ratón', 'diente']);
  });

  it('says what it counts: every time before the reader\'s place, read or skipped (C-062)', () => {
    const detail = SOURCES.find((s) => s.id === 'came-back')!.detail;
    expect(detail).toBe('Words that appear three times or more in the part of the book you have read');
    expect(detail).not.toMatch(/seen|pages you read/);
  });

  it('leaves out names and Not for me, and keeps to one sitting when asked', () => {
    const f = facts({ counts: { ratón: { met: 6 }, Pérez: { met: 8 }, diente: { met: 4 } }, outside: (w) => w === 'Pérez', only: new Set(['diente']) });
    expect(wordsOf('came-back', f).map((c) => c.word)).toEqual(['diente']);
  });

  it('offers words looked up in two sittings or more, and words coming up next', () => {
    const f = facts({ counts: { ratón: { met: 1, soon: 0 }, diente: { met: 0, soon: 4 }, cola: { soon: 1 } }, looked: (w) => (w === 'ratón' ? 2 : 0) });
    expect(wordsOf('looked-up', f).map((c) => c.word)).toEqual(['ratón']);
    expect(wordsOf('coming-up', f).map((c) => c.word)).toEqual(['diente', 'cola']);
  });

  it('offers the words of Mark the rest known that are still Known', () => {
    const f = facts({ counts: {}, marked: ['ratón', 'cola', 'ratón'], level: (w) => (w === 'ratón' ? (2 as Level) : (1 as Level)) });
    expect(wordsOf('marked', f).map((c) => c.word)).toEqual(['ratón']);
  });

  it('puts a sitting’s lookups first, and leaves words already sorted by hand out of Marked known in one go, most met first', () => {
    const sitting = facts({ counts: { ratón: { met: 9 }, diente: { met: 1 } }, only: new Set(['ratón', 'diente']), looked: (w) => (w === 'diente' ? 1 : 0) });
    expect(wordsOf('came-back', sitting).map((c) => c.word)).toEqual(['diente', 'ratón']);
    const marked = facts({ counts: { cola: { met: 2 }, pie: { met: 7 } }, marked: ['ratón', 'cola', 'pie'], level: () => 2 as Level, sorted: new Set(['ratón']) });
    expect(wordsOf('marked', marked).map((c) => c.word)).toEqual(['pie', 'cola']);
  });

  it('lists only the sources that have words', () => {
    const f = facts({ counts: { ratón: { met: 5 } } });
    expect(sourcesWithWords(f).map((s) => s.id)).toEqual(['came-back', 'before']);
    // At the book's start "Before you read" leads (SF1).
    expect(sourcesWithWords({ ...f, early: true }).map((s) => s.id)).toEqual(['before', 'came-back']);
  });

  it('offers the most used words first, round after round, never rare words before common ones (SF1, Ane 7 Dec)', () => {
    const counts: Record<string, Partial<Around>> = {};
    for (let i = 0; i < 25; i++) counts[`w${i}`] = { met: 0, ahead: 100 - i };
    counts['página'] = { ahead: 1 };
    counts['luego'] = { ahead: 2 };
    const f = facts({ counts, outside: (w) => w === 'w1', level: (w) => (w === 'w2' ? (2 as Level) : UNKNOWN) });
    const words = wordsOf('before', f).map((c) => c.word);
    // w1 is a name; w2 has a level; the rest by how often the book uses them.
    expect(words).toEqual(['w0', ...Array.from({ length: 22 }, (_, i) => `w${i + 3}`), 'luego', 'página']);
    // Once the 20 most used are sorted, the next round goes on with the next most used, not the next page's words.
    const sorted = (w: string) => w === 'w0' || /^w([2-9]|1\d|20)$/.test(w);
    expect(wordsOf('before', { ...f, level: (w) => (sorted(w) ? (2 as Level) : UNKNOWN) }).map((c) => c.word)).toEqual(['w21', 'w22', 'w23', 'w24', 'luego', 'página']);
    // A chapter's words only (SF5): those, most used first.
    expect(wordsOf('before', { ...f, only: new Set(['página', 'w5', 'w9']) }).map((c) => c.word)).toEqual(['w5', 'w9', 'página']);
  });

  it('counts the forms of one dictionary word together, and offers it once, as its most used form (Ane 7 Dec)', () => {
    const lemma: Record<string, string> = { apareciesen: 'aparecer', apareció: 'aparecer', aparece: 'aparecer' };
    const f = facts({
      counts: { apareciesen: { ahead: 1 }, apareció: { met: 1, ahead: 3 }, aparece: { ahead: 2 }, acera: { ahead: 5 }, gato: { met: 2, ahead: 2, soon: 1 } },
      family: (w) => lemma[w] ?? w,
    });
    const before = wordsOf('before', f);
    // 1 + 4 + 2 = 7 uses of aparecer: before acera (5) and gato (4), shown as apareció, its most used form.
    expect(before.map((c) => c.word)).toEqual(['apareció', 'acera', 'gato']);
    expect(before[0]).toMatchObject({ met: 1, ahead: 6 });
    // Every source: one card per dictionary word.
    expect(wordsOf('tapped', { ...f, tapped: ['aparece', 'apareciesen', 'gato'] }).map((c) => c.word)).toEqual(['aparece', 'gato']);
    expect(wordsOf('coming-up', { ...f, counts: new Map([...f.counts, ['aparece', { met: 0, ahead: 2, soon: 2 }]]) }).map((c) => c.word)).toEqual(['apareció', 'gato']);
    // Limited to one sitting's words, the form shown is one of them.
    expect(wordsOf('before', { ...f, only: new Set(['apareciesen']) }).map((c) => c.word)).toEqual(['apareciesen']);
  });

  it('offers the words a sort has left Unknown after all the others, whichever of their forms was sorted', () => {
    const counts = { ratón: { met: 9, soon: 1 }, diente: { met: 5, soon: 1 }, pie: { met: 3, soon: 1 } };
    const f = facts({ counts, looked: () => 2, sorted: new Set(['ratones']), family: (w) => (w === 'ratones' ? 'ratón' : w) });
    for (const source of ['before', 'came-back', 'looked-up', 'coming-up'] as const) expect(wordsOf(source, f).map((c) => c.word), source).toEqual(['diente', 'pie', 'ratón']);
  });

  it('offers the names of the book last, after the words a sort has left Unknown', () => {
    const counts = { rahim: { met: 9, soon: 1 }, ratón: { met: 7, soon: 1 }, pie: { met: 3, soon: 1 } };
    const f = facts({ counts, looked: () => 2, sorted: new Set(['ratón']), names: new Set(['rahim']) });
    for (const source of ['before', 'came-back', 'looked-up', 'coming-up'] as const) expect(wordsOf(source, f).map((c) => c.word), source).toEqual(['pie', 'ratón', 'rahim']);
  });

  it('says the words are getting harder when 4 of the last 6 were given a level below Known (SF3)', () => {
    expect(knownWhenHarder([known, known, learning, unknown, known, learning, unknown])).toBe(2);
    expect(knownWhenHarder([unknown, unknown, unknown, unknown, known, known, known])).toBeNull();
    expect(knownWhenHarder([unknown, unknown, unknown, unknown])).toBeNull();
    // An ignored word is a name or another language's: it says nothing of how hard the words are.
    expect(knownWhenHarder([known, known, 'skip', learning, learning, learning])).toBeNull();
  });
});

describe('one sort (SP4 to SP7)', () => {
  it('gives each word its level once and ends after the last', () => {
    let s = answered(sortOf('ratón', 'diente'), learning);
    expect(s).toMatchObject({ step: 'pass', at: 1, answers: [learning], before: { ratón: none } });
    s = answer(s, 'skip', { ...none, level: LEARNING });
    expect(s).toMatchObject({ step: 'end', at: 2, answers: [learning, 'skip'] });
    expect(s.before.diente?.level).toBe(LEARNING);
    expect(answer(s, known, none)).toBe(s);
  });

  it('undoes one word at a time, back to the first', () => {
    const s = answered(sortOf('ratón', 'diente', 'cola'), known, learning);
    const once = undo(s)!;
    expect(once.word).toBe('diente');
    expect(once.sort).toMatchObject({ at: 1, answers: [known] });
    expect(undo(once.sort)?.word).toBe('ratón');
    expect(undo(undo(once.sort)!.sort)).toBeNull();
  });

  it('carried on, shows a word at the level the reader has given it since, and Undo goes back to that level', () => {
    const s = answered(sortOf('ratón', 'diente', 'cola'), known, learning);
    const now: Record<string, Outcome> = { ratón: known, diente: known };
    const on = carriedOn(s, (word) => now[word]!, (word) => ({ ...none, level: word === 'diente' ? KNOWN : UNKNOWN }));
    expect(on.answers).toEqual([known, known]);
    expect(on.before).toEqual({ ratón: none, diente: { ...none, level: KNOWN } });
    expect(on.at).toBe(2);
  });

  it('counts the words left in a sort closed half done', () => {
    expect(wordsLeft(answered(sortOf('ratón', 'diente', 'cola'), known))).toBe(2);
  });
});

describe('counting around the reader’s place', () => {
  const wordsIn = (blocks: string[], language: string) => countedIn(readOf([blocks], language).sections[0]!);

  it('counts met before the place, ahead after it, and soon in the next pages as the warm-up takes them', () => {
    const sections = readOf([['ratón diente'], ['ratón cola ratón'], ['cola'], ['ratón']], 'es').sections;
    // A page of 4 characters: the rest of this section is the next pages.
    const counts = countsAround(sections, { sectionIndex: 1, fraction: 0.5, pageChars: 4 });
    expect(counts.get('ratón')).toEqual({ met: 2, ahead: 2, soon: 1 });
    expect(counts.get('cola')).toEqual({ met: 0, ahead: 2, soon: 1 });
    expect(counts.get('diente')).toEqual({ met: 1, ahead: 0, soon: 0 });
    // Less than a page of this section left: the next pages are the next section's.
    const next = countsAround(sections, { sectionIndex: 1, fraction: 0.5, pageChars: 100 });
    expect(next.get('cola')).toEqual({ met: 0, ahead: 2, soon: 1 });
    expect(next.get('ratón')).toEqual({ met: 2, ahead: 2, soon: 0 });
  });

  it('counts little words too, in every language', () => {
    expect(wordsIn(['El ratón de la casa y el diente'], 'es')).toEqual(['el', 'ratón', 'de', 'la', 'casa', 'y', 'el', 'diente']);
  });

  it('leaves out what is not a word to sort: initials, other languages, readings in brackets, dashes', () => {
    // "S. M." and "D." are initials; "y" before a word stays.
    expect(wordsIn(['para S. M. el Rey D. Alfonso y su padre'], 'es')).toEqual(['para', 'el', 'rey', 'alfonso', 'y', 'su', 'padre']);
    // An English preface in a French book.
    expect(wordsIn(['This is the preface of the book, with notes from the editor.', 'Il était une fois'], 'fr')).toEqual(['il', 'était', 'une', 'fois']);
    // A reading printed after its word, and a run of dashes.
    const ja = wordsIn(['倒（さかさま）にした。ーー老婆'], 'ja');
    expect(ja).not.toContain('さかさま');
    expect(ja.some((k) => /^ー+$/.test(k))).toBe(false);
  });
});

describe('Not a word (SP11)', () => {
  it('puts the longer word in the piece’s place in the pass', () => {
    const next = replaceShown(answered(sortOf('ratón', 'diente'), known), item('dientes'));
    expect(next.items.map((i) => i.word)).toEqual(['ratón', 'dientes']);
    const ended = answered(next, known);
    expect(replaceShown(ended, item('x'))).toBe(ended);
  });
});

describe('Not a word and how a word is written', () => {
  it('takes a cut word out as Not for me, calls it Not a word, and forgets that when it is answered again', () => {
    let s = cutOut(sortOf('好意', 'ratón'), none);
    expect(s.answers).toEqual(['skip']);
    expect(skipName(s, '好意')).toBe('Not a word');
    s = answer(undo(s)!.sort, 'skip', none);
    expect(skipName(s, '好意')).toBe('Ignored');
  });

  it('keeps a name’s capital when the book always writes it so inside a sentence', () => {
    expect(writtenAs('walter', ['Walter kom.', 'Då sa Walter nej.'])).toBe('Walter');
    expect(writtenAs('casa', ['Casa grande.', 'La casa es roja.'])).toBeUndefined();
    expect(writtenAs('casa', ['Casa grande.'])).toBeUndefined();
  });
});

describe('ties in Sort go by the book, not the alphabet (Ane, 10 Dec)', () => {
  it('the next pages: equal there, the word used most in the book first, then the one met first', () => {
    const counts = new Map([
      ['zorro', { met: 0, ahead: 1, soon: 1 }],
      ['abeja', { met: 0, ahead: 1, soon: 1 }],
      ['mesa', { met: 2, ahead: 4, soon: 1 }],
    ]);
    const facts = { counts, looked: () => 0, level: (): Level => UNKNOWN, outside: () => false, marked: [] };
    expect(wordsOf('coming-up', facts).map((c) => c.word)).toEqual(['mesa', 'zorro', 'abeja']);
    expect(wordsOf('before', facts).map((c) => c.word)).toEqual(['mesa', 'zorro', 'abeja']);
  });
});

describe('the sentences and the count on a word’s card', () => {
  const places = [0.1, 0.2, 0.3, 0.6, 0.9].map((at) => ({ at, sentence: `a ${at}` }));

  it('begin with the last sentence read, and those further on in the book come after all that were read', () => {
    expect(cardSentences(places, 0.3)).toEqual(['a 0.3', 'a 0.2', 'a 0.1', 'a 0.6', 'a 0.9']);
    expect(cardSentences(places, 0)[0]).toBe('a 0.1');
  });

  it('say a sentence once, also when the word is in it twice, and are few however often the word is used', () => {
    expect(cardSentences([{ at: 0.1, sentence: 'sí, sí' }, { at: 0.11, sentence: 'sí, sí' }], 1)).toEqual(['sí, sí']);
    expect(cardSentences(Array.from({ length: 3000 }, (_, i) => ({ at: i / 3000, sentence: `${i}` })), 0.5)).toHaveLength(5);
  });

  it('say how many times the word comes again', () => {
    expect([0, 1, 13].map(timesAhead)).toEqual(['Not used again in this book', '1 more time in this book', '13 more times in this book']);
  });
});
