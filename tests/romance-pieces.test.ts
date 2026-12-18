import { afterEach, describe, expect, it } from 'vitest';
import { setFormTable } from '../src/forms/registry';
import { romancePieces } from '../src/text/romance-pieces';

const table = (forms: Record<string, string[]>) => ({ size: { pairs: 1, lemmas: 1 }, family: () => 0, formsOf: () => [], candidates: (key: string) => forms[key] ?? null });
const row = (language: string, printed: string, verb: string) => romancePieces(language, printed, verb)?.map((part) => `${part.text}${part.meaning ? ` ${part.meaning}` : ''}`) ?? null;

describe('pronouns written onto a verb (Ane, 18 Dec 2026)', () => {
  afterEach(() => ['es', 'it', 'pt'].forEach((language) => setFormTable(language, null)));

  it('names the pronouns on a Spanish verb', () => {
    setFormTable('es', table({ da: ['dar'], devolviendo: ['devolver'], dime: ['decir'], di: ['decir'] }));
    expect(row('es', 'dámelo', 'dar')).toEqual(['dá', '-me me, to me', '-lo it, him']);
    expect(row('es', 'devolviéndosela', 'devolver')).toEqual(['devolviéndo', '-se himself, herself, themselves', '-la it, her']);
    expect(row('es', 'Dime', 'decir')).toEqual(['Di', '-me me, to me']);
    expect(row('es', 'comerlo', 'comer')).toEqual(['comer', '-lo it, him']);
  });

  it('names an Italian pronoun after a doubled letter', () => {
    setFormTable('it', table({ di: ['dire'], da: ['dare'] }));
    expect(row('it', 'dimmelo', 'dire')).toEqual(['di', '-mme me, to me', '-lo it, him']);
    expect(row('it', 'darglielo', 'dare')).toEqual(['dar', '-glielo it to him, it to her']);
  });

  it('names a Portuguese pronoun after a hyphen', () => {
    setFormTable('pt', table({ deixe: ['deixar'] }));
    expect(row('pt', 'dá-lo', 'dar')).toEqual(['dá', '-lo it, him']);
    expect(row('pt', 'Deixe-me', 'deixar')).toEqual(['deixe', '-me me, to me']);
    expect(row('pt', 'dir-lhe-ei', 'dizer')).toBeNull();
  });

  it('shows nothing where the rest is not a form of the verb', () => {
    setFormTable('es', table({}));
    expect(row('es', 'tele', 'tele')).toBeNull();
    expect(row('es', 'dámelo', 'dar')).toBeNull();
    expect(row('es', 'comer', 'comer')).toBeNull();
  });

  it('reads pronouns only on a verb that can take them (held-out check, 18 Dec 2026)', () => {
    setFormTable('es', table({ tira: ['tirar'], deja: ['dejar'], bueno: ['bueno'], investigad: ['investigar'] }));
    expect(row('es', 'tirase', 'tirar')).toBeNull(); // a past subjunctive, not tira + se
    expect(row('es', 'dejaste', 'dejar')).toBeNull(); // "you left", not deja + ste
    expect(row('es', 'buenos', 'bueno')).toBeNull();
    expect(row('es', 'investigados', 'investigar')).toBeNull();
    setFormTable('it', table({ scusa: ['scusare'], scusate: ['scusare'], della: ['della'] }));
    expect(row('it', 'della', 'della')).toBeNull();
    expect(row('it', 'scusate', 'scusare')).toBeNull(); // listed in the table as its own form, "excuse me" to several people
  });
});
