// @vitest-environment node
// The feminine and plural of a participle follow the verb the participle follows (src/forms/participle-rows.ts).
import { describe, expect, it } from 'vitest';
import { verbOfAgreeingParticiple } from '../src/forms/participle-rows';

const verbsOf = (language: string, first: Record<string, string>, words: string[]) => words.map((word) => verbOfAgreeingParticiple(language, word, (key) => first[key]));

describe('a participle that agrees with a noun', () => {
  it('follows its verb in Italian, French and Portuguese', () => {
    expect(verbsOf('it', { amata: 'amato', amato: 'amare', fatti: 'fatto', fatto: 'fare', perse: 'perso', perso: 'perdersi' }, ['amata', 'fatti', 'perse'])).toEqual(['amare', 'fare', 'perdersi']);
    expect(verbsOf('fr', { aimées: 'aimé', aimé: 'aimer', dite: 'dit', dit: 'dire' }, ['aimées', 'dite'])).toEqual(['aimer', 'dire']);
    expect(verbsOf('pt', { amadas: 'amado', amado: 'amar', postos: 'posto', posto: 'pôr' }, ['amadas', 'postos'])).toEqual(['amar', 'pôr']);
  });

  it('follows its verb in Dutch, but "volgende" stays with "volgend"', () => {
    expect(verbsOf('nl', { mislukte: 'mislukt', mislukt: 'mislukken', erkende: 'erkend', erkend: 'erkennen', volgende: 'volgend', volgend: 'volgen' }, ['mislukte', 'erkende', 'volgende'])).toEqual(['mislukken', 'erkennen', null]);
  });

  it('stays with a participle that is a word of its own', () => {
    expect(verbsOf('it', { prodotti: 'prodotto', prodotto: 'prodotto' }, ['prodotti'])).toEqual([null]);
  });

  it('is not the plural of a noun the table files under a verb', () => {
    expect(verbsOf('it', { canti: 'canto', canto: 'cantare', permetti: 'permetto', permetto: 'permettere' }, ['canti', 'permetti'])).toEqual([null, null]);
    expect(verbsOf('fr', { étudiants: 'étudiant', étudiant: 'étudier', notes: 'note', note: 'noter' }, ['étudiants', 'notes'])).toEqual([null, null]);
  });

  it('is left alone in other languages', () => {
    expect(verbsOf('es', { amada: 'amado', amado: 'amar' }, ['amada'])).toEqual([null]);
  });
});
