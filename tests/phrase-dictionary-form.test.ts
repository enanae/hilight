// @vitest-environment node
import { describe, expect, it } from 'vitest';
import type { ParadigmTable } from '../src/forms/paradigms';
import { dictionaryFormOf, needsFormTranslation, shownRow, verbFormIn } from '../src/phrases/dictionary-form';
import type { SavedPhrase } from '../src/phrases/db';

const row = (text: string, extra: Partial<SavedPhrase> = {}): SavedPhrase => ({
  language: 'es', id: text.toLowerCase(), text, words: text.toLowerCase().split(' '), translation: null, sentence: null, book: null, level: 1, saved: '', ...extra,
});

/** A small verb table: poder, servir, dejar and ser, each with a few of its cells, and a participle. */
const verbs: Record<string, Record<string, string>> = {
  poder: { 'ind.impf.3s': 'podía', inf: 'poder' },
  servir: { 'ind.impf.3s': 'servía', inf: 'servir' },
  dejar: { 'ind.pret.3s': 'dejó', inf: 'dejar' },
  ser: { 'subj.pres.2s': 'seas', inf: 'ser' },
  cansar: { part: 'cansado', inf: 'cansar' },
};
const table = { of: (w: string) => (verbs[w] ? [{ word: w, kind: 'verb', cells: new Map(Object.entries(verbs[w]!)) }] : []), lemmasOf: () => [] } as unknown as ParadigmTable;
const lemmas: Record<string, string> = { podía: 'poder', servía: 'servir', dejó: 'dejar', seas: 'ser', cansado: 'cansar', lados: 'lado' };
const formOf = (w: string) => lemmas[w] ?? w;
const form = (r: SavedPhrase) => dictionaryFormOf(r, formOf, verbFormIn(table));

describe('a saved phrase as a dictionary lists it (Ane, 10 Dec)', () => {
  it('writes each verb as its dictionary form and keeps the other words as read', () => {
    expect(form(row('podía soportar'))).toBe('poder soportar');
    expect(form(row('no servía para nada'))).toBe('no servir para nada');
    expect(form(row('seas tonto'))).toBe('ser tonto');
  });

  it('keeps a phrase with no verb to change, and a participle, as read', () => {
    expect(form(row('por supuesto'))).toBe('por supuesto');
    expect(form(row('por todos lados'))).toBe('por todos lados');
    expect(form(row('estaba cansado'))).toBe('estaba cansado');
  });

  it("takes the dictionary entry's own form where the phrase has one", () => {
    expect(form(row('dejó caer', { definition: { text: 'to drop', from: 'dictionary', head: 'dejar caer' } }))).toBe('dejar caer');
  });

  it('shows the translation of the form once made, and no head repeating the title', () => {
    const read = row('podía soportar', { translation: 'I could stand' });
    expect(needsFormTranslation(read, 'poder soportar')).toBe(true);
    expect(shownRow(read, 'poder soportar')).toMatchObject({ text: 'poder soportar', translation: 'I could stand' });
    const made = { ...read, formTranslation: { form: 'poder soportar', text: 'to be able to stand' } };
    expect(needsFormTranslation(made, 'poder soportar')).toBe(false);
    expect(shownRow(made, 'poder soportar')).toMatchObject({ text: 'poder soportar', translation: 'to be able to stand' });
    const entry = row('dejó caer', { definition: { text: 'to drop', from: 'dictionary', head: 'dejar caer' } });
    expect(shownRow(entry, 'dejar caer').definition).toEqual({ text: 'to drop', from: 'dictionary' });
    expect(needsFormTranslation(entry, 'dejar caer')).toBe(false);
  });
});
