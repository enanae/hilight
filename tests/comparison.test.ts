import { describe, expect, it } from 'vitest';
import { comparisonMeaning } from '../src/forms/comparison';
import { parseParadigms } from '../src/forms/paradigms';

const MORE = 'more (comparative)';
const MOST = 'most (superlative)';

/** What the row says for `printed`, a form of `lemma`, with a table of the cells given. */
function row(lang: string, lemma: string, printed: string, cells: Record<string, string> = {}, { after = '', text = '', partOfSpeech = 'Adjective', kind = 'adj' } = {}): string | null {
  const names = Object.keys(cells);
  const table = parseParadigms(names.length > 0 ? `@${kind} ${names.join(' ')}\n${lemma}\t${kind}\t${names.map((name) => `0${cells[name]}`).join(' ')}\n` : '');
  return comparisonMeaning(table, lang, lemma, printed, after, { text, partOfSpeech });
}

describe('"more" and "most" in the word panel\'s row', () => {
  it('names the comparative and the superlative that the table holds', () => {
    expect(row('en', 'big', 'bigger', { comp: 'bigger', sup: 'biggest' })).toBe(MORE);
    expect(row('en', 'big', 'biggest', { comp: 'bigger', sup: 'biggest' })).toBe(MOST);
    expect(row('sv', 'viktig', 'viktigaste', { comp: 'viktigare', sup: 'viktigast', 'sup.def': 'viktigaste' })).toBe(MOST);
  });
  it('knows them with another ending', () => {
    expect(row('de', 'groß', 'größeren', { comp: 'größer', sup: 'größten' })).toBe(MORE);
    expect(row('de', 'groß', 'größte', { comp: 'größer', sup: 'größten' })).toBe(MOST);
    expect(row('nl', 'hoog', 'hogere', { comp: 'hoger', sup: 'hoogst' })).toBe(MORE);
    expect(row('da', 'smuk', 'smukkeste', { comp: 'smukkere', sup: 'smukkest' })).toBe(MOST);
    expect(row('pl', 'ważny', 'najważniejszego', { comp: 'ważniejszy', sup: 'najważniejszy' })).toBe(MOST);
    expect(row('uk', 'важливий', 'важливіша', { comp: 'важливіший', sup: 'найважливіший' })).toBe(MORE);
  });
  it('knows those that no table holds, by their spelling', () => {
    expect(row('pl', 'szybko', 'szybciej')).toBe(MORE);
    expect(row('pl', 'szybko', 'najszybciej')).toBe(MOST);
    expect(row('en', 'well', 'better', {}, { text: 'In a good way.', partOfSpeech: 'Adverb' })).toBe(MORE);
    expect(row('ru', 'часто', 'чаще')).toBe(MORE);
    expect(row('ru', 'умный', 'умнее', { 'nom.n': 'умное' })).toBe(MORE);
    expect(row('ru', 'синий', 'синей', { 'gen.f': 'синей' })).toBeNull();
  });
  it('knows the Finnish ones by the stem', () => {
    expect(row('fi', 'vanha', 'vanhemmassa', { 'gen.sg': 'vanhan' }, { kind: 'noun' })).toBe(MORE);
    expect(row('fi', 'suuri', 'suurimpia', { 'gen.sg': 'suuren' }, { kind: 'noun' })).toBe(MOST);
    expect(row('fi', 'kaunis', 'kauniimpi', { 'gen.sg': 'kauniin' }, { kind: 'noun' })).toBe(MORE);
    expect(row('fi', 'helppo', 'helpoin', { 'gen.sg': 'helpon' }, { kind: 'noun' })).toBe(MOST);
    expect(row('fi', 'nopeasti', 'nopeammin')).toBe(MORE);
    expect(row('fi', 'hotelli', 'hotellin', {}, { partOfSpeech: 'Noun' })).toBeNull();
  });
  it('tells German "schöner als" from "ein schöner Tag"', () => {
    const cells = { comp: 'schöner', 'strong.nom.m': 'schöner' };
    expect(row('de', 'schön', 'schöner', cells, { after: ' als gestern' })).toBe(MORE);
    expect(row('de', 'schön', 'schöner', cells, { after: ' Tag im Mai' })).toBeNull();
    expect(row('de', 'schön', 'schöner', cells, { after: ', alter Baum' })).toBeNull();
    expect(row('de', 'groß', 'größer', { comp: 'größer', 'strong.nom.m': 'großer' }, { after: ' Tag' })).toBe(MORE);
  });
  it('says nothing where the definition already does, or where "more" would be wrong', () => {
    expect(row('de', 'groß', 'größer', { comp: 'größer' }, { text: 'larger, greater' })).toBeNull();
    expect(row('en', 'clever', 'cleverer', { comp: 'cleverer' }, { text: 'clever, smart' })).toBe(MORE);
    expect(row('en', 'little', 'less', { comp: 'less' })).toBeNull();
    expect(row('es', 'alto', 'alta', { 'f.sg': 'alta' })).toBeNull();
  });
});
