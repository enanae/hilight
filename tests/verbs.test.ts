// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { reflexiveListLine, verbFacts } from '../src/text/verbs';
import { isInfinitive, reflexiveOf } from '../src/dictionary/joined-pronouns';

describe('one table of verb facts (text/verbs.ts)', () => {
  it('names a reflexive verb as its dictionary does, and reads the verb back', () => {
    expect(verbFacts('es')!.reflexive!.name('dar')).toBe('darse');
    expect(verbFacts('pt')!.reflexive!.name('lembrar')).toBe('lembrar-se');
    expect(verbFacts('fr')!.reflexive!.name('asseoir')).toBe("s'asseoir");
    expect(verbFacts('it')!.reflexive!.name('ricordare')).toBe('ricordarsi');
    // porre → porsi and back (one copy wrote "porrsi", another read "pore").
    expect(verbFacts('it')!.reflexive!.name('porre')).toBe('porsi');
    expect(verbFacts('it')!.reflexive!.verbOf('porsi')).toBe('porre');
    expect(verbFacts('it')!.reflexive!.verbOf('ricordarsi')).toBe('ricordare');
    expect(verbFacts('es')!.reflexive!.verbOf('darse')).toBe('dar');
  });

  it('every reader takes the same infinitive: Portuguese compor, not Italian fuori', () => {
    expect(verbFacts('pt')!.infinitive.test('compor')).toBe(true);
    expect(verbFacts('it')!.infinitive.test('fuori')).toBe(false);
    expect(isInfinitive('it', 'porsi')).toBe(true);
    expect(reflexiveOf('it', 'porre')).toBe('porsi');
  });

  it('a reflexive verb takes être in French and essere in Italian, other verbs their usual helpers too', () => {
    expect(verbFacts('fr')!.reflexive!.helping).toEqual(['être']);
    expect(verbFacts('fr')!.auxiliaries).toEqual(['avoir', 'être']);
    expect(verbFacts('it')!.reflexive!.helping).toEqual(['essere']);
  });

  it('writes the grammar lists’ reflexive line: the dictionary’s pronoun first, the others with their subject', () => {
    expect(reflexiveListLine('nb')).toEqual(['seg', 'meg=jeg', 'deg=du', 'oss=vi', 'dere=dere']);
    expect(reflexiveListLine('nl')).toContain('ons=we');
    // Italian "se" alone is "if": only before lo, la, ne is it reflexive, so it is not on the list.
    expect(reflexiveListLine('it')).not.toContain('se');
    expect(reflexiveListLine('ru')).toBeNull();
  });
});
