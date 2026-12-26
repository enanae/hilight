// @vitest-environment node
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import { loadParadigms } from '../src/forms/paradigms';
import { AFTER_ARTICLE, classFromWordBefore } from '../src/text/degree-words';
import { fittingSense } from '../src/dictionary/sense-fit';

describe('a word after an article is a noun (cantidad, 10 Dec 2026)', () => {
  it('after an article, or an article and a short adjective', () => {
    expect(classFromWordBefore('Diez años antes, había una gran ', 'es')).toBe(AFTER_ARTICLE);
    expect(classFromWordBefore('había una ', 'es')).toBe(AFTER_ARTICLE);
    expect(classFromWordBefore('Il y avait un bon ', 'fr')).toBe(AFTER_ARTICLE);
    expect(classFromWordBefore('Era uno ', 'it')).toBe(AFTER_ARTICLE);
    expect(classFromWordBefore('muy ', 'es')).toBe('adjective or adverb');
    expect(classFromWordBefore('Hun åpnet en ', 'nb')).toBe(AFTER_ARTICLE);
    expect(classFromWordBefore('Han ', 'nb')).toBe('verb');
  });

  it('not for an adjective that stands before its noun, in the languages that put only some there (fuerte, 26 Dec 2026)', () => {
    const FORT_OR_STRONG = [{ text: 'fort, stronghold', partOfSpeech: 'Noun' }, { text: 'strong', partOfSpeech: 'Adjective' }];
    const read = (before: string, word: string, after: string, lang: string) => fittingSense(FORT_OR_STRONG, null, classFromWordBefore(before, lang, false, word, after));
    expect(read('sentía un ', 'fuerte', ' deseo por el sol', 'es')).toBe(1);
    expect(read('Hacía un ', 'mal', ' tiempo', 'es')).toBe(1);
    expect(read('avec une ', 'forte', ' pluie', 'fr')).toBe(1);
    expect(read('sentiva un ', 'forte', ' desiderio', 'it')).toBe(1);
    expect(read('sentia um ', 'forte', ' desejo', 'pt')).toBe(1);
    expect(classFromWordBefore('Après un ', 'fr', false, 'certain', ' temps')).toBe('determiner');
    // Before no other word it is the noun, as is a word not counted before nouns.
    expect(read('Era un ', 'fuerte', '.', 'es')).toBe(0);
    expect(read('Era un ', 'amigo', ' fuerte', 'es')).toBe(0);
  });

  it('after an article and a word the tables of forms give as an adjective (Norwegian, from counted text)', async () => {
    expect(classFromWordBefore('Det var en stor ', 'nb')).toBe(AFTER_ARTICLE);
    const file = readFileSync('public/forms/paradigms.nb.txt.gz');
    const found = await loadParadigms('nb', async () => new Response(gunzipSync(file).toString('utf8')));
    expect(found).not.toBeNull();
    expect(classFromWordBefore('Det var en gammel ', 'nb')).toBe(AFTER_ARTICLE);
    expect(classFromWordBefore('Det var en løper ', 'nb')).toBeUndefined();
  });

  it('reads a Norwegian noun-or-verb spelling by the word before, as counted in real text (frykter, 12 Dec 2026)', () => {
    // After a preposition, a possessive or an adjective: the noun ("i frykt", "sine møter", "store møter").
    expect(classFromWordBefore('De levde i ', 'nb')).toBe(AFTER_ARTICLE);
    expect(classFromWordBefore('Han holdt sine ', 'nb')).toBe(AFTER_ARTICLE);
    expect(classFromWordBefore('Det ble holdt store ', 'nb')).toBe(AFTER_ARTICLE);
    // After a word a verb follows in real text ("regjeringen frykter"): the verb.
    expect(classFromWordBefore('I dag ', 'nb')).not.toBe(AFTER_ARTICLE);
    expect(classFromWordBefore('Regjeringen ', 'nb')).toBe('verb');
  });

  it('reads the word after å or a modal verb as a verb in Norwegian', () => {
    expect(classFromWordBefore('Hun kunne ikke ', 'nb')).toBe('verb');
    expect(classFromWordBefore('De burde ', 'nb')).toBe('verb');
    expect(classFromWordBefore('Én løve brøler. Han vil også ', 'nb')).toBe('verb');
    expect(classFromWordBefore('Én elefant går for å ', 'nb')).toBe('verb');
    expect(classFromWordBefore('Hun kan ', 'nb')).toBe('verb');
    expect(classFromWordBefore('Han vil, ', 'nb')).toBeUndefined();
    expect(classFromWordBefore('Hun kan ', 'nb', true)).toBeUndefined();
  });

  it('not after an article that is also a pronoun, nor after al/del, nor across a noun, nor for a grammar word', () => {
    expect(classFromWordBefore('No la ', 'es')).toBeUndefined();
    expect(classFromWordBefore('Lo hizo al ', 'es')).toBeUndefined();
    expect(classFromWordBefore('Un homme ', 'fr')).toBeUndefined();
    expect(classFromWordBefore('Uno dei ragazzi ', 'it')).toBeUndefined();
    expect(classFromWordBefore('una ', 'es', true)).toBeUndefined();
    expect(classFromWordBefore('una gran, ', 'es')).toBeUndefined();
  });

  it('keeps "a lot" in the translation from choosing the slang adverb over the noun', () => {
    const senses = [
      { text: 'amount', partOfSpeech: 'Noun' },
      { text: 'quantity', partOfSpeech: 'Noun' },
      { text: 'figure', partOfSpeech: 'Noun' },
      { text: 'plenty; shedload', partOfSpeech: 'Noun' },
      { text: 'like hell; a hell of a lot; shedloads', partOfSpeech: 'Adverb' },
    ];
    const translations = { whole: 'Ten years earlier, there were a lot of portraits of what looked like a big pink ball.', own: ['lot'], to: 'en' };
    expect(fittingSense(senses, translations)).toBe(4);
    expect(fittingSense(senses, translations, 'noun')).toBe(0);
  });
});

describe('a word after a subject pronoun that starts its clause is a verb (Norwegian walk, 11 Dec)', () => {
  it('at the sentence start, after punctuation or a conjunction, not after the verb', () => {
    expect(classFromWordBefore('Hun ', 'nb')).toBe('verb');
    expect(classFromWordBefore('Det regner, og jeg ', 'nb')).toBe('verb');
    expect(classFromWordBefore('«Nei», sa han ', 'nb')).toBeUndefined();
  });
});
