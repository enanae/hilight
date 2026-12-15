// @vitest-environment node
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

  it('lays a personal pronoun out as its grammar lists it: subject, object, possessive (Swedish han)', () => {
    const han: Paradigm = { word: 'han', kind: 'pron', cells: new Map([['subj', 'han'], ['obj', 'honom'], ['poss', 'hans']]) };
    const table = layParadigm('sv', han, () => 0)!;
    expect(table.groups[0]!.cards[0]!.title).toBe('Pronoun');
    expect(table.groups[0]!.cards[0]!.cells.map((c) => [c.label, c.form])).toEqual([
      ['subject', 'han'],
      ['object', 'honom'],
      ['possessive', 'hans'],
    ]);
    const er: Paradigm = { word: 'er', kind: 'pron', cells: new Map([['nom', 'er'], ['acc', 'ihn'], ['dat', 'ihm'], ['gen', 'seiner']]) };
    expect(layParadigm('de', er, () => 0)!.groups[0]!.cards[0]!.cells.map((c) => c.label)).toEqual(['nominative', 'accusative', 'dative', 'genitive']);
  });

  it('lays an article out as a grid of gender and number (Spanish el), and German der as a column of cases per gender', () => {
    const el: Paradigm = { word: 'el', kind: 'art', cells: new Map([['m.sg', 'el'], ['f.sg', 'la'], ['m.pl', 'los'], ['f.pl', 'las']]) };
    const card = layParadigm('es', el, () => 0)!.groups[0]!.cards[0]!;
    expect(card.title).toBe('Article');
    expect(card.cells.map((c) => c.form)).toEqual(['el', 'la', 'los', 'las']);
    const der: Paradigm = { word: 'der', kind: 'art', cells: new Map([['art.nom.m', 'der'], ['art.dat.m', 'dem'], ['art.dat.f', 'der']]) };
    const groups = layParadigm('de', der, () => 0)!.groups;
    expect(groups.map((g) => g.name)).toEqual(['der', 'die']);
    expect(groups[0]!.cards[0]!.cells.map((c) => [c.label, c.form])).toEqual([
      ['nominative', 'der'],
      ['dative', 'dem'],
    ]);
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
    expect(layParadigm('ja', TENER, () => 0)).toBeNull();
  });
});

describe('layParadigm for more languages (story CH8)', () => {
  const paradigm = (word: string, kind: Paradigm['kind'], cells: Record<string, string>, gender?: Paradigm['gender']): Paradigm => ({
    word,
    kind,
    cells: new Map(Object.entries(cells)),
    ...(gender && { gender }),
  });

  it('lays a French verb out by mood, with French pronouns, and pt-BR reads Portuguese', () => {
    const table = layParadigm('fr', paradigm('parler', 'verb', { 'ind.pres.1s': 'parle', 'ind.past.3s': 'parla', 'sub.pres.1p': 'parlions', inf: 'parler' }), () => 0)!;
    expect(table.groups.map((g) => g.name)).toEqual(['Indicative', 'Subjunctive', '']);
    expect(table.groups[0]!.cards.map((c) => [c.title, c.cells.map((cell) => [cell.label, cell.form])])).toEqual([
      ['Present', [['je', 'parle']]],
      ['Simple past', [['il, elle, on', 'parla']]],
    ]);
    expect(layParadigm('pt-BR', paradigm('falar', 'verb', { 'ind.pres.1s': 'falo' }), () => 0)!.groups[0]!.cards[0]!.cells[0]!.label).toBe('eu');
  });

  it("names a French or Italian noun's row by its articles, l' before a vowel and lo before s and a consonant", () => {
    const row = (language: string, word: string, gender: 'm' | 'f') =>
      layParadigm(language, paradigm(word, 'noun', { sg: word, pl: `${word}s` }, gender), () => 0)!.groups[0]!.cards[0]!.grid!.rows[0]!.label;
    expect(row('fr', 'chat', 'm')).toBe('le / les');
    expect(row('fr', 'arbre', 'm')).toBe("l' / les");
    expect(row('fr', 'homme', 'm')).toBe('');
    expect(row('it', 'studente', 'm')).toBe('lo / gli');
    expect(row('it', 'libro', 'm')).toBe('il / i');
    expect(row('it', 'casa', 'f')).toBe('la / le');
    expect(row('pt', 'casa', 'f')).toBe('a / as');
  });

  it('lays a German adjective out by gender, each with its three declensions in one column, its comparison above them', () => {
    const table = layParadigm('de', paradigm('groß', 'adj', { pred: 'groß', comp: 'größer', 'strong.nom.m': 'großer', 'weak.nom.m': 'große', 'mixed.nom.m': 'großer', 'strong.dat.f': 'großer' }), () => 0)!;
    // Four gender columns don't fit a phone: genders are a pick-one row, groups with no form left out.
    // The buttons are the articles: "Masculine, Feminine, Neuter, Plural" don't fit a small phone.
    expect(table.groups.map((g) => g.name)).toEqual(['', 'der', 'die']);
    expect(table.groups[1]!.cards.map((c) => [c.title, c.cells.map((cell) => [cell.label, cell.form])])).toEqual([
      ['Masculine, no article', [['nominative', 'großer']]],
      ['Masculine, after der, die, das', [['nominative', 'große']]],
      ['Masculine, after ein, kein, mein', [['nominative', 'großer']]],
    ]);
  });

  it('gives a Russian adjective a column of cases per gender, with both accusatives where living beings differ', () => {
    const table = layParadigm('ru', paradigm('большой', 'adj', { 'nom.m': 'большой', 'acc.m': 'большой', 'acc.m.anim': 'большого', 'nom.f': 'большая', 'short.f': 'велика' }), () => 0)!;
    expect(table.groups.map((g) => g.name)).toEqual(['он', 'она']);
    expect(table.groups[0]!.cards[0]!.title).toBe('Masculine');
    expect(table.groups[0]!.cards[0]!.cells.map((c) => c.label)).toEqual(['nominative', 'accusative (inanimate)', 'accusative (animate)']);
    expect(table.groups[1]!.cards[0]!.cells.map((c) => c.label)).toEqual(['nominative', 'short form']);
  });

  it('draws a Russian or Polish noun as cases down the side, singular and plural across the top', () => {
    const grid = layParadigm('ru', paradigm('дом', 'noun', { 'nom.sg': 'дом', 'nom.pl': 'дома', 'gen.sg': 'дома', 'gen.pl': 'домов' }, 'm'), () => 0)!.groups[0]!.cards[0]!.grid!;
    expect(grid.columns).toEqual(['singular', 'plural']);
    expect(grid.rows.map((r) => [r.label, r.cells.map((c) => c?.form)])).toEqual([
      ['nominative', ['дом', 'дома']],
      ['genitive', ['дома', 'домов']],
    ]);
  });

  it('lays out an English verb, a Finnish noun and a Hindi verb', () => {
    expect(layParadigm('en', paradigm('go', 'verb', { inf: 'go', '3s': 'goes', past: 'went' }), () => 0)!.groups[0]!.cards[0]!.cells.map((c) => c.label)).toEqual([
      'base form',
      'he, she, it',
      'past',
    ]);
    expect(layParadigm('fi', paradigm('talo', 'noun', { 'ine.sg': 'talossa' }), () => 0)!.groups[0]!.cards[0]!.cells[0]!.label).toBe('singular inessive (in)');
    expect(layParadigm('hi', paradigm('बोलना', 'verb', { 'hab.m.sg': 'बोलता', inf: 'बोलना' }), () => 0)!.groups.map((g) => g.name)).toEqual(['Tenses', '']);
  });

  it('lays a Japanese verb out as plain and polite rows, each said and denied, then its other forms', () => {
    const table = layParadigm('ja', paradigm('食べる', 'verb', { 'plain.now': '食べる', 'plain.not': '食べない', 'polite.past': '食べました', te: '食べて' }), () => 0)!;
    expect(table.groups.map((g) => g.name)).toEqual(['Plain and polite', 'Other forms']);
    expect(table.groups[0]!.cards[0]!.cells.map((c) => c.form)).toEqual(['食べる', '食べない', '食べました']);
    expect(table.groups[1]!.cards[0]!.cells.map((c) => [c.label, c.form])).toEqual([['and, and then', '食べて']]);
  });

  it('lays a Turkish verb out by tense with its persons, and a noun by case, then with my, your, his', () => {
    const verb = layParadigm('tr', paradigm('gelmek', 'verb', { 'pres.1s': 'geliyorum', 'past.3s': 'geldi', 'neg.past.3s': 'gelmedi', inf: 'gelmek' }), () => 0)!;
    expect(verb.groups.map((g) => g.name)).toEqual(['Tenses', 'Not', '']);
    expect(verb.groups[0]!.cards[0]!.cells.map((c) => [c.label, c.form])).toEqual([['ben', 'geliyorum']]);
    const noun = layParadigm('tr', paradigm('ev', 'noun', { 'dat.sg': 'eve', 'poss.1s': 'evim' }), () => 0)!;
    expect(noun.groups.map((g) => g.name)).toEqual(['Cases', 'My, your, his']);
    expect(noun.groups[1]!.cards[0]!.cells.map((c) => [c.label, c.form])).toEqual([['my', 'evim']]);
  });

  it('lays a Hindi pronoun out by case, then whose', () => {
    const laid = layParadigm('hi', paradigm('मैं', 'pron', { 'dir.sg': 'मैं', 'erg.sg': 'मैंने', 'gen.sg': 'मेरा', 'gen.i.sg': 'मेरी' }), () => 0)!;
    expect(laid.groups.map((g) => g.name)).toEqual(['Cases', 'Whose']);
    expect(laid.groups[0]!.cards[0]!.cells.map((c) => c.form)).toEqual(['मैं', 'मैंने']);
    expect(laid.groups[1]!.cards[0]!.cells.map((c) => c.form)).toEqual(['मेरा', 'मेरी']);
  });

  it('lays a Korean pronoun out as a noun with its particles', () => {
    expect(layParadigm('ko', paradigm('나', 'pron', { topic: '나는', subject: '내가' }), () => 0)!.groups[0]!.cards[0]!.cells.map((c) => c.form)).toEqual(['나는', '내가']);
  });
});
