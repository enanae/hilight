import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { setFormTable } from '../src/forms/registry';
import { pronounsAfterVerb } from '../src/text/portuguese-pronouns';

const FORMS: Record<string, string[]> = { deixe: ['deixar'], viu: ['ver'], viram: ['ver'], disse: ['dizer'], faz: ['fazer'], fez: ['fazer'], vimos: ['ver', 'vir'], vamos: ['ir'], abri: ['abrir'], dir: [], segunda: ['segundo'] };

const row = (printed: string, after: string, verb: string) => {
  const found = pronounsAfterVerb(printed, after, verb);
  return found && [found.verbForm, ...found.parts.map((part) => [part.text, part.meaning].filter(Boolean).join(' '))];
};

describe('pronouns after a Portuguese verb, which the page keeps as words of their own', () => {
  beforeEach(() => setFormTable('pt', { size: { pairs: 1, lemmas: 1 }, family: () => 0, formsOf: () => [], candidates: (key: string) => FORMS[key] ?? null }));
  afterEach(() => setFormTable('pt', null));

  it('names the pronoun printed after the hyphen', () => {
    expect(row('Viu', '-a na rua.', 'ver')).toEqual(['viu', 'Viu', '-a it, her']);
    expect(row('Deixe', '-me ver', 'deixar')).toEqual(['deixe', 'Deixe', '-me me, to me']);
    expect(row('disse', '-lhe:', 'dizer')).toEqual(['disse', 'disse', '-lhe to him, to her, to you']);
  });

  it('gives back the letter a verb loses before -lo, -la and -nos, so that its own form is named', () => {
    expect(row('comê', '-lo.', 'comer')).toEqual(['comer', 'comê', '-lo it, him']);
    expect(row('abri', '-la', 'abrir')).toEqual(['abrir', 'abri', '-la it, her']); // "to open it", not "I opened"
    expect(row('fá', '-lo', 'fazer')?.[0]).toBe('faz');
    expect(row('fê', '-lo', 'fazer')?.[0]).toBe('fez');
    expect(row('vimo', '-los', 'ver')?.[0]).toBe('vimos');
    expect(row('Vamo', '-nos', 'ir')?.[0]).toBe('vamos');
  });

  it('says that -nos after a nasal ending may be "them"', () => {
    expect(row('viram', '-nos', 'ver')?.at(-1)).toBe('-nos us, to us, them');
    expect(row('disse', '-nos', 'dizer')?.at(-1)).toBe('-nos us, to us');
  });

  it('has nothing where no pronoun follows, or not one it can name', () => {
    expect(row('viu', ' a rua', 'ver')).toBeNull();
    expect(row('segunda', '-feira', 'segundo')).toBeNull();
    expect(row('dir', '-lhe-ei', 'dizer')).toBeNull(); // the pronoun stands inside a future
    expect(row('vendem', '-se casas', 'vender')).toBeNull(); // "are sold", not "themselves"
    expect(row('casa', '-a', 'casa')).toBeNull();
  });
});
