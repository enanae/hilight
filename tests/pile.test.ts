// @vitest-environment node
import { describe, expect, it } from 'vitest';
import {
  answer,
  SOURCES,
  changeAnswer,
  changeAtEnd,
  chooseCard,
  chooseLevelAtCheck,
  outcomeAt,
  cleanSort,
  stretchCounts,
  cutOut,
  metLine,
  replaceItem,
  saveCheck,
  skipName,
  gettingHarder,
  keepAnswered,
  sourcesWithWords,
  startSort,
  tally,
  undo,
  wordsLeft,
  wordsOf,
  writtenAs,
  type Before,
  type PileFacts,
  type Sort,
  type SortItem,
} from '../src/pile/pile';
import { countsAround, type Around } from '../src/pile/scan';
import { countedIn, readOf } from './read-of';
import { UNKNOWN, type Level } from '../src/types';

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

const item = (word: string): SortItem => ({ word, met: 3, ahead: 1, looked: 0, sentence: `Un ${word} aquí.`, stretches: stretchCounts([0.1]), readTo: 0.2 });

function sortOf(...words: string[]): Sort {
  return startSort('es', 'book-1', 'came-back', words.map(item));
}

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

  it('says the words are getting harder when 4 of the last 6 answers were Not sure (SF3)', () => {
    expect(gettingHarder({ answers: ['know', 'unsure', 'unsure', 'know', 'unsure', 'unsure'] })).toBe(true);
    expect(gettingHarder({ answers: ['unsure', 'unsure', 'unsure', 'unsure', 'know', 'know', 'know'] })).toBe(false);
    expect(gettingHarder({ answers: ['unsure', 'unsure', 'unsure', 'unsure'] })).toBe(false);
  });

  it('says how often a word was met', () => {
    expect(metLine({ met: 6, ahead: 2, looked: 2 })).toBe('Seen 6 times, 2 more in the pages ahead · looked up 2 times');
    expect(metLine({ met: 1, ahead: 0, looked: 1 })).toBe('Seen once, none in the pages ahead');
  });
});

describe('one sort (SP4 to SP7)', () => {
  it('goes through the pass to the check, where answers can change and nothing is saved', () => {
    let s = sortOf('ratón', 'diente', 'Pérez');
    s = answer(answer(answer(s, 'know'), 'unsure'), 'name');
    expect(s.step).toBe('check');
    s = changeAnswer(s, 0, 'skip');
    expect(s.answers).toEqual(['skip', 'unsure', 'name']);
    expect(s.saved).toEqual({});
    expect(tally(s)).toEqual({ know: 0, unsure: 1, name: 1, skip: 1 });
  });

  it('closed half way through the pass, saves the words answered and keeps the rest to carry on (R18)', () => {
    const none: Before = { level: UNKNOWN, name: false, skip: false };
    const half = answer(answer(sortOf('ratón', 'diente', 'casa', 'perro'), 'know'), 'unsure');
    const kept = keepAnswered(half, { ratón: none, diente: none, casa: none, perro: none })!;
    expect(kept.save).toEqual({ ratón: { level: 2 } });
    expect(kept.sort?.items.map((i) => i.word)).toEqual(['casa', 'perro']);
    expect(kept.sort?.step).toBe('pass');
    expect(kept.sort?.at).toBe(0);
    expect(keepAnswered(sortOf('ratón'), { ratón: none })).toBeNull();
    const all = keepAnswered(answer(sortOf('ratón'), 'know'), { ratón: none })!;
    expect(all.save).toEqual({ ratón: { level: 2 } });
    expect(all.sort?.step).toBe('end');
  });

  it('saves the check, then gives each Not sure card a level, then ends', () => {
    let s = answer(answer(sortOf('ratón', 'diente'), 'know'), 'unsure');
    const before: Record<string, Before> = { ratón: { level: UNKNOWN, name: false, skip: false }, diente: { level: UNKNOWN, name: false, skip: false } };
    const checked = saveCheck(s, before);
    expect(checked.save).toEqual({ ratón: { level: 2 } });
    s = checked.sort;
    expect(s.step).toBe('cards');
    const chosen = chooseCard(s, { level: 1 as Level })!;
    expect(chosen.word).toBe('diente');
    s = chosen.sort;
    expect(s.step).toBe('end');
    expect(s.saved).toEqual({ ratón: { level: 2 }, diente: { level: 1 } });
    s = changeAtEnd(s, 'ratón', 'skip');
    expect(s.saved.ratón).toBe('skip');
  });

  it('takes a level chosen on a word\'s strip at the check as its answer, saved only with the check (rule 1)', () => {
    let s = answer(answer(answer(sortOf('ratón', 'diente', 'casa'), 'unsure'), 'know'), 'know');
    s = chooseLevelAtCheck(s, 0, 1 as Level);
    expect(s.answers[0]).toBe('know');
    expect(outcomeAt(s, 0)).toEqual({ level: 1 });
    expect(s.saved).toEqual({});
    s = chooseLevelAtCheck(s, 1, UNKNOWN);
    expect(s.answers[1]).toBe('unsure');
    s = chooseLevelAtCheck(s, 2, 2 as Level);
    expect(outcomeAt(s, 2)).toEqual({ level: 2 });
    const none: Before = { level: UNKNOWN, name: false, skip: false };
    expect(saveCheck(s, { ratón: none, diente: none, casa: none }).save).toEqual({ ratón: { level: 1 }, casa: { level: 2 } });
    // An answer button pressed afterwards wins over the strip's level.
    expect(outcomeAt(changeAnswer(s, 0, 'know'), 0)).toEqual({ level: 2 });
  });

  it('goes to the end at once when nothing was Not sure', () => {
    const s = answer(sortOf('ratón'), 'know');
    expect(saveCheck(s, {}).sort.step).toBe('end');
  });

  it('undoes one step at a time, taking back what was saved', () => {
    let s = answer(answer(sortOf('ratón', 'diente', 'cola'), 'know'), 'unsure');
    s = undo(s).sort;
    expect(s.at).toBe(1);
    expect(s.answers).toEqual(['know']);
    s = answer(answer(s, 'unsure'), 'unsure');
    expect(undo(s).sort.step).toBe('pass');
    s = saveCheck(s, {}).sort;
    s = chooseCard(s, { level: 1 as Level })!.sort;
    const back = undo(s);
    expect(back.restore).toEqual(['diente']);
    expect(back.sort.card).toBe(0);
    const toCheck = undo(back.sort);
    expect(toCheck.sort.step).toBe('check');
    expect(toCheck.restore).toEqual(['ratón']);
  });

  it('counts the words left in a sort closed half done', () => {
    const s = answer(sortOf('ratón', 'diente', 'cola'), 'know');
    expect(wordsLeft(s)).toBe(2);
  });

  it('keeps a stored sort only when it is well formed', () => {
    const s = answer(sortOf('ratón'), 'know');
    expect(cleanSort(JSON.parse(JSON.stringify(s)))).toEqual(s);
    // Kept by a version from before 22 Dec 2026: every place instead of the stretches.
    const older = { ...s, items: s.items.map(({ stretches: _, ...rest }) => ({ ...rest, places: [0.1] })) };
    expect(cleanSort(older)).toEqual(s);
    expect(cleanSort({ ...s, source: 'nowhere' })).toBeNull();
    expect(cleanSort({ ...s, items: [] })).toBeNull();
    expect(cleanSort('x')).toBeNull();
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
    const s = answer(sortOf('ratón', 'diente'), 'know');
    const next = replaceItem(s, 1, item('dientes'));
    expect(next.items.map((i) => i.word)).toEqual(['ratón', 'dientes']);
    expect(replaceItem(saveCheck(answer(next, 'know'), {}).sort, 0, item('x')).items[0]!.word).toBe('ratón');
  });
});

describe('Not a word and how a word is written', () => {
  it('takes a cut word out as Not for me, calls it Not a word, and forgets that when it is answered again', () => {
    let s = cutOut(sortOf('好意', 'ratón'));
    expect(s.answers).toEqual(['skip']);
    expect(skipName(s, '好意')).toBe('Not a word');
    expect(cleanSort(JSON.parse(JSON.stringify(s)))).toEqual(s);
    s = undo(s).sort;
    s = answer(s, 'skip');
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
