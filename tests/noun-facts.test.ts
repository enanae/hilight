// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { parseParadigms } from '../src/forms/paradigms';
import { nounFactsFromTable } from '../src/forms/noun-facts';

const es = parseParadigms(['@noun sg pl f.sg f.pl', '@verb inf', 'casa\tnoun\t= 4s - -\tf', 'casa\tverb\t=', 'sorpresa\tnoun\t= 8s - -\tf', 'estudiante\tnoun\t= 10s - -\tmf', 'gafas\tnoun\t- =\tf', 'perro\tnoun\t= 5s - -'].join('\n'));
const de = parseParadigms(['@noun nom.sg nom.pl', 'Haus\tnoun\t= 1äuser\tn', 'Leute\tnoun\t- =\tm'].join('\n'));

describe('nounFactsFromTable', () => {
  it('gives a noun its article from the tables', () => {
    expect(nounFactsFromTable('es', es, 'sorpresa', null)).toEqual({ article: 'la', plural: null, after: null });
    expect(nounFactsFromTable('es', es, 'Sorpresa', 'Noun')).toEqual({ article: 'la', plural: null, after: null });
  });
  it('waits for the dictionary when the spelling is also another kind of word', () => {
    expect(nounFactsFromTable('es', es, 'casa', null)).toBeUndefined();
    expect(nounFactsFromTable('es', es, 'casa', 'Noun')).toEqual({ article: 'la', plural: null, after: null });
    expect(nounFactsFromTable('es', es, 'casa', 'Verb')).toBeUndefined();
    // A pronoun is no noun, though its class's name ends in one ("et jeg", "les ils"; 14 Dec 2026).
    expect(nounFactsFromTable('es', es, 'casa', 'Pronoun')).toBeUndefined();
    // A name takes no article: Casa as a name is not "la Casa" (17 Dec 2026, "el Tomás", "la Ximena").
    expect(nounFactsFromTable('es', es, 'casa', 'Proper noun')).toBeUndefined();
  });
  it('gives no article to a noun of either gender, and leaves a noun with no gender to the dictionary', () => {
    expect(nounFactsFromTable('es', es, 'estudiante', null)).toEqual({ article: null, plural: null, after: null });
    expect(nounFactsFromTable('es', es, 'perro', null)).toBeUndefined();
  });
  it('uses the plural article for a noun used in the plural only', () => {
    expect(nounFactsFromTable('es', es, 'gafas', null)).toEqual({ article: 'las', plural: null, after: null });
    expect(nounFactsFromTable('de', de, 'Leute', null)).toEqual({ article: 'die', plural: null, after: null });
  });
  it('gives a German noun its plural, found from lower case too', () => {
    expect(nounFactsFromTable('de', de, 'haus', null)).toEqual({ article: 'das', plural: 'Häuser', after: null });
  });
  it('says nothing where the language shows no article or the tables are not there', () => {
    expect(nounFactsFromTable('fi', es, 'sorpresa', null)).toBeUndefined();
    expect(nounFactsFromTable('es', null, 'sorpresa', null)).toBeUndefined();
  });
});
